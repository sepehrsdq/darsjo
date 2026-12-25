"""Seed a realistic demo school: idempotent, safe to re-run."""

import datetime
import random
import struct
import zlib
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.academic.models import ClassRoom, Enrollment, Offering, ScheduleSlot, Subject
from apps.accounts.models import User
from apps.core.text import build_national_id as make_national_id
from apps.core.text import to_persian_digits
from apps.meetings.models import GuestAttendance, Recording, Session

YEARS = "1405-1406"
CLASSES = [("سوم الف", 3), ("سوم ب", 3), ("چهارم الف", 4), ("چهارم ب", 4)]
SUBJECTS = [
    ("ریاضی", "#0D9488", "calculator"),
    ("علوم", "#2563EB", "flask"),
    ("فارسی", "#D97706", "book-open"),
    ("قرآن", "#7C3AED", "book"),
    ("اجتماعی", "#DB2777", "globe"),
    ("هنر", "#F59E0B", "palette"),
]
FIRST_NAMES = ["علی", "زهرا", "محمد", "فاطمه", "امیر", "سارا", "رضا", "مریم", "حسین", "نرگس"]
LAST_NAMES = ["رضایی", "محمدی", "حسینی", "کریمی", "نوری", "احمدی", "صادقی", "موسوی"]
DEMO_GUESTS = ["زهرا رضایی", "محمد احمدی", "فاطمه کریمی", "علی موسوی", "سارا نوری"]


def _demo_pdf(lines):
    """A tiny valid PDF made by hand (no PDF library needed)."""
    def esc(text):
        return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    ops = ["BT", "/F1 20 Tf", "60 780 Td", f"({esc(lines[0])}) Tj", "/F1 12 Tf", "0 -34 Td"]
    for line in lines[1:]:
        ops.append(f"({esc(line)}) Tj")
        ops.append("0 -20 Td")
    ops.append("ET")
    stream = "\n".join(ops).encode("latin-1", "replace")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R "
        b"/Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
    xref_pos = len(out)
    out += f"xref\n0 {len(objects) + 1}\n".encode() + b"0000000000 65535 f \n"
    for offset in offsets:
        out += f"{offset:010d} 00000 n \n".encode()
    out += (
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n"
    ).encode()
    return bytes(out)


def _demo_png(width=480, height=260):
    """A small valid PNG of a worksheet card, encoded without Pillow."""
    def chunk(kind, data):
        return (
            struct.pack(">I", len(data))
            + kind
            + data
            + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
        )

    rows = bytearray()
    for y in range(height):
        rows.append(0)  # filter type: none
        if y < 46:
            rows += bytes((13, 148, 136)) * width
            continue
        row = bytearray()
        for x in range(width):
            if (x - width * 0.74) ** 2 + (y - height * 0.6) ** 2 < 58**2:
                row += bytes((251, 191, 36))
            elif 48 < x < width * 0.55 and (96 < y < 104 or 138 < y < 146 or 180 < y < 188):
                row += bytes((16, 49, 46))
            else:
                row += bytes((246, 252, 251))
        rows += row
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(bytes(rows), 6))
        + chunk(b"IEND", b"")
    )


class Command(BaseCommand):
    help = "Create demo classes, subjects, teachers, students and offerings."

    def add_arguments(self, parser):
        parser.add_argument("--students", type=int, default=24, help="students per class")
        parser.add_argument(
            "--force",
            action="store_true",
            help="allow seeding outside DEBUG (accounts get known passwords)",
        )
        parser.add_argument(
            "--demo",
            action="store_true",
            help="also seed finished sessions, sample recordings, guest visits and demo files",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG and not options["force"]:
            raise CommandError(
                "seed_demo creates accounts with known passwords. Run it locally "
                "or pass --force if this is a throwaway demo server."
            )
        random.seed(1405)
        per_class = options["students"]

        admin, created = User.objects.get_or_create(
            username="admin",
            defaults={"first_name": "مدیر", "last_name": "سامانه", "role": "admin", "is_staff": True},
        )
        if created:
            admin.set_password("Admin@1405pass")
            admin.save()

        teachers = []
        for index, name in enumerate(["خانم رضایی", "آقای محمدی", "خانم کریمی", "آقای نوری"], start=1):
            username = f"teacher{index}"
            first_name, _, last_name = name.partition(" ")
            teacher, created = User.objects.get_or_create(
                username=username,
                defaults={"first_name": first_name, "last_name": last_name, "role": "teacher"},
            )
            if created:
                teacher.set_password("Teacher@1405")
            teacher.first_name = first_name
            teacher.last_name = last_name
            teacher.role = "teacher"
            teacher.save()
            teachers.append(teacher)

        subjects = []
        for title, color, icon in SUBJECTS:
            subject, _ = Subject.objects.update_or_create(title=title, defaults={"color": color, "icon": icon})
            subjects.append(subject)

        rooms = []
        for name, grade in CLASSES:
            room, _ = ClassRoom.objects.get_or_create(name=name, year=YEARS, defaults={"grade": grade})
            if room.grade != grade:
                room.grade = grade
                room.save(update_fields=["grade"])
            rooms.append(room)

        offerings = []
        for room_index, room in enumerate(rooms):
            for subject_index, subject in enumerate(subjects):
                teacher = teachers[(room_index + subject_index) % len(teachers)]
                offering, _ = Offering.objects.get_or_create(
                    class_room=room, subject=subject, year=YEARS, defaults={"teacher": teacher}
                )
                offering.teacher = teacher
                offering.save(update_fields=["teacher"])
                offerings.append(offering)
                ScheduleSlot.objects.filter(offering=offering).delete()
                day = (subject_index + room_index) % 5
                start = datetime.time(8 + subject_index, 0)
                end = datetime.time(8 + subject_index, 45)
                ScheduleSlot.objects.create(offering=offering, weekday=day, start_time=start, end_time=end)

        counter = 0
        for room in rooms:
            for index in range(per_class):
                counter += 1
                first = FIRST_NAMES[counter % len(FIRST_NAMES)]
                last = LAST_NAMES[(counter * 3) % len(LAST_NAMES)]
                username = f"student{counter:03d}"
                national_id = make_national_id(20_000_000 + counter)
                student, created = User.objects.get_or_create(
                    username=username,
                    defaults={
                        "first_name": first,
                        "last_name": last,
                        "role": "student",
                        "national_id": national_id,
                        "must_change_password": True,
                    },
                )
                if created:
                    student.set_password(national_id)
                    student.save()
                Enrollment.objects.update_or_create(
                    student=student, year=YEARS, defaults={"class_room": room, "is_active": True}
                )

        extra = {}
        if options["demo"]:
            extra = self._seed_showcase(offerings)

        self.stdout.write(
            self.style.SUCCESS(
                f"seed ok: {len(rooms)} classes, {len(subjects)} subjects, {len(teachers)} teachers, "
                f"{User.objects.filter(role='student').count()} students, {len(offerings)} offerings"
            )
        )
        if extra:
            self.stdout.write(
                f"demo: {extra['sessions']} sessions, {extra['recordings']} recordings, "
                f"{extra['visits']} guest visits, {extra['files']} files in {settings.FILES_ROOT}"
            )
        self.stdout.write("admin / Admin@1405pass  •  teacher1 / Teacher@1405  •  student001 / <national id>")

    # ------------------------------------------------------------------ demo scene

    def _seed_showcase(self, offerings):
        """Fill the lesson pages for the public demo: past sessions, sample
        recordings, a few guest visits and small files in each teacher's folder.
        """
        base = str(getattr(settings, "PUBLIC_BASE_URL", "https://kelaas.example.ir")).rstrip("/")
        now = timezone.now()
        sessions_made = recordings_made = visits_made = 0

        for index, offering in enumerate(offerings):
            for number, title, days_ago, minutes in (
                (1, "معرفی و شروع درس", 9, 18),
                (2, "تمرین و مرور", 4, 22),
            ):
                started = now - datetime.timedelta(days=days_ago, hours=1)
                ended = started + datetime.timedelta(minutes=minutes)
                session, created = Session.objects.update_or_create(
                    meeting_id=f"darsjo-{offering.pk}-s{number}",
                    defaults={
                        "offering": offering,
                        "number": number,
                        "title": title,
                        "started_by": offering.teacher,
                        "started_at": started,
                        "ended_at": ended,
                        "status": Session.Status.ENDED,
                    },
                )
                sessions_made += int(created)
                if number != 1:
                    continue
                _, recording_created = Recording.objects.update_or_create(
                    record_id=f"demo-{offering.pk}-s1",
                    defaults={
                        "offering": offering,
                        "session": session,
                        "name": (
                            f"{offering.subject.title} — {offering.class_room.name} — "
                            f"جلسه {to_persian_digits(number)}"
                        ),
                        "playback_url": f"{base}/demo/classroom?mode=replay&session={session.pk}",
                        "duration_seconds": minutes * 60,
                        "size_bytes": minutes * 60 * 120_000,
                        "published_at": ended + datetime.timedelta(minutes=6),
                        "is_deleted": False,
                    },
                )
                recordings_made += int(recording_created)
                for guest_name in DEMO_GUESTS[: 2 + index % 3]:
                    _, visit_created = GuestAttendance.objects.get_or_create(
                        session=session,
                        full_name=guest_name,
                        defaults={"user_agent": "darsjo-demo"},
                    )
                    visits_made += int(visit_created)

        files_written = self._write_demo_files({offering.teacher for offering in offerings})
        return {
            "sessions": sessions_made,
            "recordings": recordings_made,
            "visits": visits_made,
            "files": files_written,
        }

    def _write_demo_files(self, teachers):
        root = Path(settings.FILES_ROOT)
        written = 0
        for teacher in teachers:
            folder = root / teacher.username
            folder.mkdir(parents=True, exist_ok=True)
            samples = {
                "جزوهٔ درس.pdf": _demo_pdf(
                    [
                        "Darsjo demo worksheet",
                        f"Teacher: {teacher.username}",
                        "",
                        "1)  2 + 3 = ....",
                        "2)  12 / 4 = ....",
                        "3)  7 x 6 = ....",
                        "",
                        "Sample lesson file for the public demo.",
                    ]
                ),
                "کاربرگ تمرین.png": _demo_png(),
                "یادداشت کلاس.txt": (
                    "یادداشت‌های کلاس نمونه\n"
                    "این فایل برای نمایش بخش «فایل‌های درس» ساخته شده است.\n"
                ).encode("utf-8"),
            }
            for name, data in samples.items():
                target = folder / name
                if not target.exists() or target.read_bytes() != data:
                    target.write_bytes(data)
                    written += 1
        return written
