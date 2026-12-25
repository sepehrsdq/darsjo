from pathlib import Path
from urllib.parse import quote

from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.accounts.serializers import UserBriefSerializer

from .models import ClassRoom, Enrollment, Offering, ScheduleSlot, Subject

User = get_user_model()


def _lesson_folder(offering):
    """The folder the file panel should open for this lesson.

    Returns the lesson's own ``<class>-<subject>`` folder when it exists, an
    empty string when the teacher keeps the files in their home folder (which is
    what happens in practice), and the folder name when the tree is unreadable.
    """
    root = Path(settings.FILES_ROOT)
    try:
        if (root / offering.files_path).is_dir():
            return offering.folder_name
        if (root / offering.teacher.username).is_dir():
            return ""
    except OSError:
        pass
    return offering.folder_name


class SubjectSerializer(serializers.ModelSerializer):
    offeringCount = serializers.SerializerMethodField()

    class Meta:
        model = Subject
        fields = ["id", "title", "color", "icon", "offeringCount"]

    def get_offeringCount(self, obj):
        return obj.offerings.count()


class ClassRoomSerializer(serializers.ModelSerializer):
    studentCount = serializers.SerializerMethodField()
    offeringCount = serializers.SerializerMethodField()

    class Meta:
        model = ClassRoom
        fields = ["id", "name", "grade", "year", "studentCount", "offeringCount"]

    def get_studentCount(self, obj):
        return getattr(obj, "student_total", None) or obj.enrollments.filter(is_active=True).count()

    def get_offeringCount(self, obj):
        return obj.offerings.count()


class ScheduleSlotSerializer(serializers.ModelSerializer):
    weekdayLabel = serializers.CharField(source="get_weekday_display", read_only=True)

    class Meta:
        model = ScheduleSlot
        fields = ["id", "offering", "weekday", "weekdayLabel", "start_time", "end_time"]
        read_only_fields = ["offering"]


class OfferingSerializer(serializers.ModelSerializer):
    subject = SubjectSerializer(read_only=True)
    teacher = UserBriefSerializer(read_only=True)
    classRoom = ClassRoomSerializer(source="class_room", read_only=True)
    schedule = ScheduleSlotSerializer(many=True, read_only=True)
    filesPath = serializers.CharField(source="files_path", read_only=True)
    meetingsUrl = serializers.SerializerMethodField()
    filesUrl = serializers.SerializerMethodField()
    studentCount = serializers.SerializerMethodField()
    recordingCount = serializers.SerializerMethodField()
    sessions = serializers.SerializerMethodField()
    nextSessionNumber = serializers.SerializerMethodField()
    isRunning = serializers.SerializerMethodField()
    guestUrl = serializers.SerializerMethodField()

    class Meta:
        model = Offering
        fields = [
            "id", "subject", "teacher", "classRoom", "year", "is_active",
            "schedule", "filesPath", "meetingsUrl", "filesUrl", "studentCount", "recordingCount",
            "sessions", "nextSessionNumber", "isRunning", "guestUrl",
        ]

    def _files_url(self, obj):
        """Deep link into the lesson folder of the file panel.

        The panel's root is each teacher's own home, so the path is just
        ``/<class>-<subject>``; an admin gets ``owner=`` so the panel opens the
        right teacher's home instead of its own. When the teacher has not made a
        per-lesson folder, the link opens their home folder instead of an empty
        path.
        """
        base = str(getattr(settings, "FILES_PUBLIC_URL", "") or "").rstrip("/")
        # In the demo the real file panel lives on its own service/domain; when
        # it is not wired up, fall back to the bundled mock page.
        if settings.DEMO_MODE and (not base or base == "https://files.example.ir"):
            params = [f"owner={quote(obj.teacher.username)}"]
            folder = _lesson_folder(obj)
            if folder:
                params.append(f"path={quote(folder)}")
            return f"/demo/files?{'&'.join(params)}"
        if not base:
            return ""
        request = self.context.get("request")
        role = getattr(getattr(request, "user", None), "role", "")
        folder = _lesson_folder(obj)
        path = f"path=/{quote(folder)}" if folder else ""
        if role == "admin":
            owner = f"owner={quote(obj.teacher.username)}"
            return f"{base}/?{owner}&{path}" if path else f"{base}/?{owner}"
        if role == "teacher":
            return f"{base}/?{path}" if path else f"{base}/"
        return ""

    def get_meetingsUrl(self, obj):
        return self._files_url(obj)

    def get_filesUrl(self, obj):
        return self._files_url(obj)

    def get_studentCount(self, obj):
        return obj.class_room.enrollments.filter(is_active=True).count()

    def get_recordingCount(self, obj):
        return obj.recordings.filter(is_deleted=False).count()

    def get_sessions(self, obj):
        from apps.meetings.serializers import SessionSerializer

        return SessionSerializer(obj.sessions.all(), many=True).data

    def get_nextSessionNumber(self, obj):
        from apps.meetings.services import next_session_number

        return next_session_number(obj)

    def get_isRunning(self, obj):
        from apps.meetings.services import offering_is_running

        return offering_is_running(obj)

    def get_guestUrl(self, obj):
        from apps.meetings.services import guest_url

        return guest_url(obj)


class OfferingWriteSerializer(serializers.ModelSerializer):
    class_room = serializers.PrimaryKeyRelatedField(queryset=ClassRoom.objects.all())
    subject = serializers.PrimaryKeyRelatedField(queryset=Subject.objects.all())
    teacher = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(role="teacher"))

    class Meta:
        model = Offering
        fields = ["id", "class_room", "subject", "teacher", "year", "is_active"]

    def validate(self, attrs):
        if self.instance:
            year = attrs.get("year") or self.instance.year
        else:
            year = attrs.get("year")
        qs = Offering.objects.filter(
            class_room=attrs.get("class_room", getattr(self.instance, "class_room", None)),
            subject=attrs.get("subject", getattr(self.instance, "subject", None)),
            year=year,
        )
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("این درس قبلاً برای این کلاس در همین سال ثبت شده است.")
        return attrs


class EnrollmentSerializer(serializers.ModelSerializer):
    studentName = serializers.CharField(source="student.full_name", read_only=True)
    studentUsername = serializers.CharField(source="student.username", read_only=True)
    classRoomName = serializers.CharField(source="class_room.name", read_only=True)

    class Meta:
        model = Enrollment
        fields = ["id", "student", "studentName", "studentUsername", "class_room", "classRoomName", "year", "is_active"]
