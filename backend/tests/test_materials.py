"""Lesson materials: the folder a teacher uploads once and every session reuses."""

import os
import tempfile
from pathlib import Path

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.meetings import materials
from apps.meetings.models import Recording, Session

from .helpers import enroll, make_admin, make_classroom, make_offering, make_student, make_teacher


class MaterialTestsMixin:
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.settings_override = override_settings(FILES_ROOT=Path(self.tmp.name))
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)

        self.teacher = make_teacher("teacher1")
        self.other_teacher = make_teacher("teacher2")
        self.admin = make_admin("admin1")
        self.classroom = make_classroom("سوم الف")
        self.offering = make_offering(self.classroom, self.teacher)

        self.folder = Path(self.tmp.name) / self.offering.files_path
        self.folder.mkdir(parents=True)
        (self.folder / "تمرین-فصل-۱.pdf").write_bytes(b"%PDF-1.4 test")
        (self.folder / "video.mp4").write_bytes(b"\x00\x00\x00\x18ftypmp42")
        (self.folder / "notes.txt").write_text("سلام", encoding="utf-8")
        (self.folder / ".hidden").write_text("x", encoding="utf-8")
        nested = self.folder / "هفتهٔ دوم"
        nested.mkdir()
        (nested / "کاربرگ.docx").write_bytes(b"PK\x03\x04")

        # A file that lives outside the lesson folder must never be reachable.
        (Path(self.tmp.name) / "secret.txt").write_text("top secret", encoding="utf-8")

        # The panel drops deleted folders here; they must stay invisible.
        deleted = Path(self.tmp.name) / "_deleted"
        deleted.mkdir()
        (deleted / "old.pdf").write_bytes(b"old")


class MaterialListingTests(MaterialTestsMixin, TestCase):
    def test_lists_files_and_skips_hidden_and_deleted(self):
        names = {item["name"] for item in materials.list_files(self.offering)}
        self.assertIn("تمرین-فصل-۱.pdf", names)
        self.assertIn("کاربرگ.docx", names)
        self.assertNotIn(".hidden", names)
        self.assertNotIn("old.pdf", names)

    def test_nested_folder_is_reported(self):
        rows = {item["name"]: item for item in materials.list_files(self.offering)}
        self.assertEqual(rows["کاربرگ.docx"]["folder"], "هفتهٔ دوم")
        self.assertEqual(rows["کاربرگ.docx"]["kind"], "doc")

    def test_missing_folder_is_empty_not_an_error(self):
        empty = make_offering(self.classroom, self.other_teacher, title="علوم")
        self.assertEqual(materials.list_files(empty), [])

    def test_files_kept_in_the_teacher_home_are_still_listed(self):
        # In practice teachers upload straight into their home folder and never
        # create the per-lesson sub-folder, so the home folder is the fallback.
        home = Path(self.tmp.name) / self.other_teacher.username
        home.mkdir()
        (home / "جزوهٔ-علوم.pdf").write_bytes(b"%PDF-1.4")
        lesson = make_offering(self.classroom, self.other_teacher, title="علوم")
        names = {item["name"] for item in materials.list_files(lesson)}
        self.assertEqual(names, {"جزوهٔ-علوم.pdf"})
        token = materials.signature(lesson, "جزوهٔ-علوم.pdf")
        self.assertIsNotNone(materials.resolve_file(lesson, "جزوهٔ-علوم.pdf"))
        self.assertTrue(materials.verify(lesson, "جزوهٔ-علوم.pdf", token))

    def test_signed_path_rejects_traversal_and_outside_files(self):
        for rel in ["../secret.txt", "/etc/passwd", "..%2fsecret.txt", "", "http://x/y"]:
            self.assertIsNone(materials.resolve_file(self.offering, rel), rel)

    def test_signature_detects_a_tampered_path(self):
        rel = "notes.txt"
        token = materials.signature(self.offering, rel)
        self.assertTrue(materials.verify(self.offering, rel, token))
        self.assertFalse(materials.verify(self.offering, "video.mp4", token))

    def test_signature_is_bound_to_the_lesson(self):
        token = materials.signature(self.offering, "notes.txt")
        other = make_offering(self.classroom, self.other_teacher, title="علوم")
        self.assertFalse(materials.verify(other, "notes.txt", token))


class MaterialEndpointTests(MaterialTestsMixin, TestCase):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.session = Session.objects.create(
            offering=self.offering,
            number=1,
            meeting_id=f"darsjo-{self.offering.pk}-s1",
            status=Session.Status.ENDED,
        )
        self.recording = Recording.objects.create(
            record_id="rec-1",
            offering=self.offering,
            session=self.session,
            name="ضبط جلسهٔ ۱",
            playback_url="https://bbb.test/playback/rec-1",
            duration_seconds=125,
        )

    def test_guest_sees_files_and_recordings_with_signed_links(self):
        response = self.client.get(f"/api/guest/{self.offering.guest_token}/materials")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["fileCount"], 4)
        self.assertEqual(body["recordingCount"], 1)
        file_row = next(item for item in body["files"] if item["name"] == "notes.txt")
        self.assertIn("sig=", file_row["url"])
        self.assertTrue(file_row["url"].startswith(f"/api/guest/{self.offering.guest_token}/materials/file?"))
        self.assertEqual(body["recordings"][0]["sessionNumberLabel"], "۱")
        self.assertIn("/api/recordings/", body["recordings"][0]["downloadUrl"])

    def test_guest_downloads_a_file(self):
        listing = self.client.get(f"/api/guest/{self.offering.guest_token}/materials").json()
        row = next(item for item in listing["files"] if item["name"] == "notes.txt")
        response = self.client.get(row["url"])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(b"".join(response.streaming_content), "سلام".encode("utf-8"))
        self.assertEqual(response["X-Content-Type-Options"], "nosniff")
        response.close()

    def test_guest_cannot_download_without_a_valid_signature(self):
        response = self.client.get(
            f"/api/guest/{self.offering.guest_token}/materials/file",
            {"path": "secret.txt", "sig": "0" * 40},
        )
        self.assertEqual(response.status_code, 404)

    def test_svg_is_forced_to_download(self):
        rel = "تصویر.svg"
        (self.folder / rel).write_text("<svg xmlns='http://www.w3.org/2000/svg'/>", encoding="utf-8")
        token = materials.signature(self.offering, rel)
        response = self.client.get(
            f"/api/guest/{self.offering.guest_token}/materials/file",
            {"path": rel, "sig": token},
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("attachment", response["Content-Disposition"])
        self.assertEqual(response["Content-Security-Policy"], "default-src 'none'; sandbox")
        response.close()

    def test_member_teacher_and_admin_can_list(self):
        self.client.force_login(self.teacher)
        self.assertEqual(self.client.get(f"/api/offerings/{self.offering.pk}/materials").status_code, 200)
        self.client.force_login(self.admin)
        self.assertEqual(self.client.get(f"/api/offerings/{self.offering.pk}/materials").status_code, 200)

    def test_other_teacher_and_outsider_are_refused(self):
        self.client.force_login(self.other_teacher)
        self.assertEqual(self.client.get(f"/api/offerings/{self.offering.pk}/materials").status_code, 403)
        outsider = make_student("student9", must_change=False)
        self.client.force_login(outsider)
        self.assertEqual(self.client.get(f"/api/offerings/{self.offering.pk}/materials").status_code, 403)


class RecordingDeleteTests(MaterialTestsMixin, TestCase):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.session = Session.objects.create(
            offering=self.offering,
            number=1,
            meeting_id=f"darsjo-{self.offering.pk}-s1",
            status=Session.Status.ENDED,
        )
        self.recording = Recording.objects.create(
            record_id="rec-del",
            offering=self.offering,
            session=self.session,
            playback_url="https://bbb.test/playback/rec-del",
        )

    def test_teacher_hides_their_own_recording(self):
        self.client.force_login(self.teacher)
        response = self.client.delete(f"/api/recordings/{self.recording.pk}")
        self.assertEqual(response.status_code, 204)
        self.recording.refresh_from_db()
        self.assertTrue(self.recording.is_deleted)
        self.assertFalse(self.offering.recordings.filter(is_deleted=False).exists())

    def test_admin_can_hide_any_recording(self):
        self.client.force_login(self.admin)
        self.assertEqual(self.client.delete(f"/api/recordings/{self.recording.pk}").status_code, 204)

    def test_other_teacher_and_student_are_refused(self):
        self.client.force_login(self.other_teacher)
        self.assertEqual(self.client.delete(f"/api/recordings/{self.recording.pk}").status_code, 403)
        student = make_student("student7", must_change=False)
        enroll(student, self.classroom)
        self.client.force_login(student)
        self.assertEqual(self.client.delete(f"/api/recordings/{self.recording.pk}").status_code, 403)
        self.recording.refresh_from_db()
        self.assertFalse(self.recording.is_deleted)

    def test_hidden_recording_disappears_from_the_list(self):
        self.client.force_login(self.teacher)
        self.client.delete(f"/api/recordings/{self.recording.pk}")
        body = self.client.get(f"/api/offerings/{self.offering.pk}").json()
        rows = body["sessions"][0]["recordings"]
        self.assertEqual(rows, [])
        self.assertEqual(body["sessions"][0]["recordingCount"], 0)
