from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.catalog.models import Session

# (email, name, bio). They have no password and no OAuth identity, so nobody can sign in as them.
CREATORS = [
    ("meera@demo.invalid", "Meera Krishnan", "Vipassana practitioner teaching since 2011."),
    ("arjun@demo.invalid", "Arjun Rawat", "Hatha and Iyengar yoga, based in Rishikesh."),
    ("tara@demo.invalid", "Tara D'Souza", "Sound artist working with bowls, gongs and voice."),
]

# (creator index, title, category, price, days ahead, hour UTC, minutes, capacity, description)
SESSIONS = [
    (0, "Morning stillness: a guided sit", "meditation", 0, 1, 1, 30, 40,
     "Half an hour to begin the day without a screen full of news. We settle the body, "
     "follow the breath, and finish with a few minutes of open silence.\n\nNo experience "
     "needed. A chair is as good as a cushion."),
    (1, "Hatha yoga for stiff mornings", "yoga", 349, 2, 2, 60, 20,
     "A slow, floor-based class for people who sit all day. Hips, hamstrings and upper back, "
     "with long holds and plenty of props.\n\nBring a mat, two thick books and a belt or scarf."),
    (2, "Full-moon sound bath", "sound", 599, 4, 14, 75, 30,
     "Lie down, put on headphones, and let an hour of Himalayan bowls and gong wash through. "
     "Streamed in high-quality stereo.\n\nPlease use headphones rather than speakers."),
    (0, "Pranayama foundations", "breathwork", 449, 5, 13, 60, 16,
     "Learn three classical breathing practices: nadi shodhana, bhramari and ujjayi. What each "
     "one does, when to use it, and when not to.\n\nNot suitable during pregnancy or with "
     "uncontrolled high blood pressure."),
    (1, "Read your own birth chart", "astrology", 799, 7, 12, 90, 12,
     "A practical introduction to Vedic charts. Bring your birth time and place, and leave able "
     "to find your lagna, moon sign and current dasha.\n\nCharts are generated before class."),
    (2, "One hour, one decision", "coaching", 1499, 8, 11, 60, 1,
     "A private conversation about something you have been putting off. We map the options, name "
     "what is really in the way, and agree on one next step."),
    (0, "Loving-kindness evening circle", "meditation", 199, 9, 14, 45, 25,
     "A gentle metta practice followed by an open circle. Share if you like, or just listen."),
    (1, "Sun salutations, slowly", "yoga", 299, 11, 1, 45, 20,
     "Twelve rounds of surya namaskar taken apart and put back together. Ideal if you have been "
     "rushing through them for years."),
]  # fmt: skip


class Command(BaseCommand):
    help = "Add sample creators and sessions. Does nothing if they already exist."

    @transaction.atomic
    def handle(self, *args, **options):
        if User.objects.filter(email=CREATORS[0][0]).exists():
            self.stdout.write("Demo data already present.")
            return
        creators = [
            User.objects.create_user(email, name=name, bio=bio, role=User.Role.CREATOR)
            for email, name, bio in CREATORS
        ]
        today = timezone.now().replace(minute=30, second=0, microsecond=0)
        for index, title, category, price, days, hour, minutes, capacity, text in SESSIONS:
            Session.objects.create(
                creator=creators[index],
                title=title,
                description=text,
                category=category,
                price=price,
                starts_at=today.replace(hour=hour) + timedelta(days=days),
                duration_minutes=minutes,
                capacity=capacity,
                meeting_url="https://meet.example.com/demo-room",
            )
        self.stdout.write(f"Added {len(SESSIONS)} demo sessions.")
