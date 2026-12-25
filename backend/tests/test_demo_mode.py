"""Showcase demo mode: no BigBlueButton, a mock classroom and seeded sample data."""

import tempfile
from io import StringIO
from pathlib import Path
from unittest.mock import patch

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.meetings.models import GuestAttendance, Recording, Session
from apps.meetings.services import end_class, start_class, sync_recordings

from .helpers import (
    FakeBBB,
    enroll,
    make_classroom,
    make_offering,
    make_student,
    make_teacher,
)


class DemoClassFlowTests(TestCase):
    def setUp(self):
        cache.clear()
        patcher = patch("apps.meetings.services.BBBClient", return_value=FakeBBB())
        self.bbb_patch = patcher.start()
        self.addCleanup(patcher.stop)
        self.bbb = self.bbb_patch.return_value
        self.teacher = make_teacher("teacher1")
        self.classroom = make_classroom("سوم الف")
        self.offering = make_offering(self.classroom, self.teacher)
        self.client = APIClient()

    @override_settings(DEMO_MODE=True)
    def test_starting_a_class_points_at_the_mock_classroom(self):
        result = start_class(self.teacher, self.offering)
        self.assertEqual(self.bbb.created, [])
        self.assertTrue(result["url"].startswith("/demo/classroom?"))
        self.assertIn("role=moderator", result["url"])
        self.assertEqual(result["session"].status, Session.Status.RUNNING)

    @override_settings(DEMO_MODE=True)
    def test_guest_sees_the_class_as_running_and_joins_the_mock_room(self):
        start_class(self.teacher, self.offering)
        info = self.client.get(f"/api/guest/{self.offering.guest_token}").json()
        self.assertTrue(info["running"])

        response = self.client.post(
            f"/api/guest/{self.offering.guest_token}/join",
            {"firstName": "زهرا", "lastName": "رضایی"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["joinUrl"].startswith("/demo/classroom?"))
        self.assertEqual(GuestAttendance.objects.count(), 1)

    @override_settings(DEMO_MODE=True)
    def test_student_joins_the_mock_room_while_the_class_is_running(self):
        student = make_student("student1", must_change=False)
        enroll(student, self.classroom)
        self.client.force_login(student)

        response = self.client.post(f"/api/offerings/{self.offering.pk}/join")
        self.assertEqual(response.status_code, 409)

        start_class(self.teacher, self.offering)
        response = self.client.post(f"/api/offerings/{self.offering.pk}/join")
        self.assertEqual(response.status_code, 200)
        self.assertIn("/demo/classroom?", response.json()["joinUrl"])

    @override_settings(DEMO_MODE=True)
    def test_ending_and_recording_refresh_never_call_bbb(self):
        start_class(self.teacher, self.offering)
        closed = end_class(self.teacher, self.offering)
        self.assertEqual(closed, 1)
        self.assertEqual(self.bbb.ended, [])
        self.assertEqual(
            self.offering.sessions.filter(status=Session.Status.ENDED).count(), 1
        )
        self.assertEqual(sync_recordings(self.offering), 0)

    @override_settings(DEMO_MODE=True)
    def test_recordings_offer_watch_only_and_no_download(self):
        session = Session.objects.create(
            offering=self.offering,
            number=1,
            title="معرفی",
            meeting_id=f"darsjo-{self.offering.pk}-s1",
            status=Session.Status.ENDED,
        )
        Recording.objects.create(
            record_id="demo-1-s1",
            offering=self.offering,
            session=session,
            name="ضبط نمونه",
            playback_url="/demo/classroom?mode=replay&session=1",
            duration_seconds=60,
        )
        self.client.force_login(self.teacher)
        body = self.client.get(f"/api/offerings/{self.offering.pk}").json()
        recording = body["sessions"][0]["recordings"][0]
        self.assertEqual(recording["downloadUrl"], "")

        guest = self.client.get(f"/api/guest/{self.offering.guest_token}/materials").json()
        self.assertEqual(guest["recordings"][0]["downloadUrl"], "")

    @override_settings(DEMO_MODE=True, FILES_PUBLIC_URL="https://files.example.ir")
    def test_lesson_links_to_the_mock_file_panel_when_no_portal_is_configured(self):
        self.client.force_login(self.teacher)
        body = self.client.get(f"/api/offerings/{self.offering.pk}").json()
        self.assertTrue(body["filesUrl"].startswith("/demo/files?"))
        self.assertIn("owner=teacher1", body["filesUrl"])
        self.assertEqual(body["meetingsUrl"], body["filesUrl"])

    @override_settings(DEMO_MODE=True, FILES_PUBLIC_URL="https://files.darsjo.qqsp.ir")
    def test_lesson_links_to_the_demo_file_portal_when_configured(self):
        self.client.force_login(self.teacher)
        body = self.client.get(f"/api/offerings/{self.offering.pk}").json()
        self.assertTrue(body["filesUrl"].startswith("https://files.darsjo.qqsp.ir/"))
        health = self.client.get("/api/health/").json()
        self.assertEqual(health["filesUrl"], "https://files.darsjo.qqsp.ir")

    @override_settings(DEMO_MODE=True, FILES_PUBLIC_URL="https://files.example.ir")
    def test_health_has_no_files_url_without_a_real_portal(self):
        self.assertNotIn("filesUrl", self.client.get("/api/health/").json())

    @override_settings(DEMO_MODE=True)
    def test_health_endpoint_announces_the_demo(self):
        body = self.client.get("/api/health/").json()
        self.assertTrue(body["ok"])
        self.assertTrue(body["demo"])

    def test_health_answers_with_and_without_a_trailing_slash(self):
        # Next strips trailing slashes on rewrites (308), so both must answer 200.
        self.assertEqual(self.client.get("/api/health/").status_code, 200)
        self.assertEqual(self.client.get("/api/health").status_code, 200)

    def test_a_normal_deployment_does_not_claim_to_be_a_demo(self):
        body = self.client.get("/api/health/").json()
        self.assertFalse(body["demo"])


class DemoSeedTests(TestCase):
    def test_seed_demo_with_demo_flag_fills_lessons_and_files(self):
        with tempfile.TemporaryDirectory() as root:
            with override_settings(
                FILES_ROOT=Path(root),
                PUBLIC_BASE_URL="https://demo.test",
                DEMO_MODE=True,
            ):
                cache.clear()
                out = StringIO()
                call_command("seed_demo", "--force", "--demo", "--students", "1", stdout=out)
                self.assertIn("demo:", out.getvalue())

                sessions = Session.objects.filter(status=Session.Status.ENDED)
                self.assertGreaterEqual(sessions.count(), 2)
                recordings = Recording.objects.filter(record_id__startswith="demo-")
                self.assertGreaterEqual(recordings.count(), 1)
                first = recordings.order_by("pk").first()
                self.assertTrue(first.playback_url.startswith("https://demo.test/demo/classroom?mode=replay"))

                pdf = next(Path(root).rglob("*.pdf"))
                self.assertEqual(pdf.read_bytes()[:5], b"%PDF-")
                png = next(Path(root).rglob("*.png"))
                self.assertEqual(png.read_bytes()[:8], b"\x89PNG\r\n\x1a\n")

                # The guest link of a lesson shows the seeded files and recordings.
                client = APIClient()
                offering = first.offering
                listing = client.get(f"/api/guest/{offering.guest_token}/materials").json()
                self.assertGreaterEqual(listing["fileCount"], 3)
                self.assertGreaterEqual(listing["recordingCount"], 1)

                # Running it twice does not duplicate the seeded rows.
                call_command("seed_demo", "--force", "--demo", "--students", "1", stdout=StringIO())
                self.assertEqual(Recording.objects.filter(record_id__startswith="demo-").count(), recordings.count())
