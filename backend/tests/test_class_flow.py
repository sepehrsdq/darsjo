"""One-click class start, room capacity and the room's microphone policy."""

import tempfile
from pathlib import Path
from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.core.exceptions import DomainError
from apps.meetings.bbb import BBBClient
from apps.meetings.models import Session
from apps.meetings.services import room_capacity, start_class, start_session

from .helpers import (
    FakeBBB,
    enroll,
    make_admin,
    make_classroom,
    make_offering,
    make_student,
    make_teacher,
)


class AutoSessionTests(TestCase):
    def setUp(self):
        patcher = patch("apps.meetings.services.BBBClient", return_value=FakeBBB())
        self.addCleanup(patcher.stop)
        self.bbb = patcher.start()
        from django.core.cache import cache

        cache.clear()

        self.teacher = make_teacher("teacher1")
        self.classroom = make_classroom("سوم الف")
        self.offering = make_offering(self.classroom, self.teacher)

    def test_start_creates_the_next_session_by_itself(self):
        self.assertEqual(self.offering.sessions.count(), 0)
        result = start_class(self.teacher, self.offering)
        self.assertTrue(result["url"])
        session = self.offering.sessions.get()
        self.assertEqual(session.number, 1)
        self.assertEqual(session.status, Session.Status.RUNNING)
        self.assertIsNotNone(session.started_at)

    def test_second_class_gets_number_two(self):
        first = start_class(self.teacher, self.offering)["session"]
        first.status = Session.Status.ENDED
        first.save(update_fields=["status"])
        second = start_class(self.teacher, self.offering)["session"]
        self.assertEqual(second.number, 2)
        self.assertTrue(self.bbb.created_kwargs[0]["meeting_id"].endswith("-s1"))

    def test_a_planned_session_is_reused(self):
        planned = Session.objects.create(
            offering=self.offering, number=1, meeting_id=f"darsjo-{self.offering.pk}-s1"
        )
        result = start_class(self.teacher, self.offering)
        self.assertEqual(result["session"].pk, planned.pk)

    def test_admin_still_cannot_open_a_class(self):
        admin = make_admin("admin1")
        with self.assertRaises(DomainError) as ctx:
            start_class(admin, self.offering)
        self.assertEqual(ctx.exception.code, "teacher_only")

    def test_api_endpoint_starts_without_creating_a_session_first(self):
        client = APIClient()
        client.force_login(self.teacher)
        response = client.post(f"/api/offerings/{self.offering.pk}/start")
        self.assertEqual(response.status_code, 200)
        self.assertIn("joinUrl", response.json())
        self.assertEqual(self.offering.sessions.count(), 1)


class RoomCapacityTests(TestCase):
    def setUp(self):
        self.teacher = make_teacher("teacher1")
        self.classroom = make_classroom("سوم الف")
        self.offering = make_offering(self.classroom, self.teacher)

    @override_settings(MAX_CLASS_PARTICIPANTS=60)
    def test_guest_classes_get_the_floor_even_with_no_enrollments(self):
        self.assertEqual(room_capacity(self.offering), 60)

    @override_settings(MAX_CLASS_PARTICIPANTS=60)
    def test_a_bigger_class_raises_the_ceiling(self):
        for index in range(55):
            student = make_student(f"student{index}", must_change=False)
            enroll(student, self.classroom)
        self.assertEqual(room_capacity(self.offering), 65)

    @override_settings(MAX_CLASS_PARTICIPANTS=30)
    def test_the_setting_is_never_below_the_safe_minimum(self):
        self.assertEqual(room_capacity(self.offering), 30)


class MeetingOptionsTests(TestCase):
    """The room must open muted but never mic-locked, so one pupil can be un-muted."""

    def test_create_meeting_asks_for_per_user_unmute(self):
        captured = {}

        def fake_call(call, params=None):
            captured["call"] = call
            captured["params"] = params
            return object()

        client = BBBClient(base_url="https://bbb.test/bigbluebutton/api", secret="s", verify_tls=False)
        with patch.object(client, "_call", side_effect=fake_call):
            client.create_meeting(
                meeting_id="m1",
                name="کلاس",
                attendee_pw="a",
                moderator_pw="m",
                record=True,
                max_participants=60,
                logout_url="https://meet.test/x",
            )

        params = captured["params"]
        self.assertEqual(captured["call"], "create")
        self.assertEqual(params["maxParticipants"], 60)
        self.assertEqual(params["muteOnStart"], "true")
        self.assertEqual(params["allowModsToUnmuteUsers"], "true")
        self.assertEqual(params["lockSettingsDisableMic"], "false")
        self.assertEqual(params["lockSettingsDisableCam"], "false")
        self.assertEqual(params["webcamsOnlyForModerator"], "false")
        self.assertEqual(params["record"], "true")


class FilesUrlTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.teacher = make_teacher("teacher1")
        self.admin = make_admin("admin1")
        self.classroom = make_classroom("سوم الف")
        self.offering = make_offering(self.classroom, self.teacher)

    @override_settings(FILES_PUBLIC_URL="https://files.example.ir")
    def test_teacher_link_opens_their_lesson_folder(self):
        self.client.force_login(self.teacher)
        body = self.client.get(f"/api/offerings/{self.offering.pk}").json()
        self.assertTrue(body["filesUrl"].startswith("https://files.example.ir/?path=/"))
        self.assertNotIn("owner=", body["filesUrl"])

    @override_settings(FILES_PUBLIC_URL="https://files.example.ir")
    def test_admin_link_names_the_owner(self):
        self.client.force_login(self.admin)
        body = self.client.get(f"/api/offerings/{self.offering.pk}").json()
        self.assertIn("owner=teacher1", body["filesUrl"])

    @override_settings(FILES_PUBLIC_URL="https://files.example.ir")
    def test_student_gets_no_panel_link(self):
        student = make_student("student1", must_change=False)
        enroll(student, self.classroom)
        self.client.force_login(student)
        body = self.client.get(f"/api/offerings/{self.offering.pk}").json()
        self.assertEqual(body["filesUrl"], "")

    def test_link_falls_back_to_the_teacher_home_when_no_lesson_folder(self):
        # Nothing under FILES_ROOT yet, so only the home folder can exist.
        with tempfile.TemporaryDirectory() as root:
            with override_settings(FILES_PUBLIC_URL="https://files.example.ir", FILES_ROOT=Path(root)):
                home = Path(root) / self.teacher.username
                home.mkdir()
                self.client.force_login(self.teacher)
                body = self.client.get(f"/api/offerings/{self.offering.pk}").json()
                self.assertEqual(body["filesUrl"], "https://files.example.ir/")

                self.client.force_login(self.admin)
                body = self.client.get(f"/api/offerings/{self.offering.pk}").json()
                self.assertEqual(body["filesUrl"], "https://files.example.ir/?owner=teacher1")

                # Once the real lesson folder exists, the link points at it again.
                (home / self.offering.folder_name).mkdir()
                self.client.force_login(self.teacher)
                body = self.client.get(f"/api/offerings/{self.offering.pk}").json()
                self.assertIn("path=/", body["filesUrl"])
