"""
CLI tool for securely creating the initial administrator account.
Does not expose a public registration endpoint.

Security:
Passwords must always be entered interactively via hidden prompts (getpass)
to prevent exposure in shell history, process tables (ps/Task Manager), and logs.

Usage:
    python app/core/create_admin.py
"""
import sys
import os
import getpass
import argparse

# Ensure backend root is in sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from sqlalchemy.orm import Session
from app.core.database import SessionLocal
from app.core.security import get_password_hash
from app.models import User, UserRole


def create_admin(email: str, full_name: str, password: str, phone: str = None):
    db: Session = SessionLocal()
    try:
        email_clean = email.strip().lower()
        existing_user = db.query(User).filter(User.email == email_clean).first()
        if existing_user:
            print(f"[!] Error: A user with email '{email_clean}' already exists.")
            sys.exit(1)

        admin_user = User(
            full_name=full_name.strip(),
            email=email_clean,
            phone=phone.strip() if phone else None,
            password_hash=get_password_hash(password),
            role=UserRole.ADMIN,
            is_active=True
        )
        db.add(admin_user)
        db.commit()
        db.refresh(admin_user)
        print(f"[✓] Administrator '{admin_user.full_name}' ({admin_user.email}) successfully created.")
        print(f"    User ID: {admin_user.id}")
        print(f"    Role: {admin_user.role.value}")
    except Exception as e:
        db.rollback()
        print(f"[!] Failed to create administrator: {e}")
        sys.exit(1)
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(
        description="Create the initial ServiceTrack administrator user securely.\n"
                    "Passwords are intentionally prompt-only to avoid shell history leakage."
    )
    parser.add_argument("--email", help="Admin email address (optional, prompted if omitted)")
    parser.add_argument("--name", help="Admin full name (optional, prompted if omitted)")
    parser.add_argument("--phone", help="Admin phone number (optional)", default=None)

    args = parser.parse_args()

    email = args.email
    name = args.name
    phone = args.phone

    if not email:
        email = input("Admin Email: ").strip()
    if not name:
        name = input("Admin Full Name: ").strip()

    # Passwords MUST always be prompted through hidden inputs
    password = getpass.getpass("Admin Password: ").strip()
    if not password:
        print("[!] Error: Password cannot be empty.")
        sys.exit(1)

    confirm = getpass.getpass("Confirm Password: ").strip()
    if password != confirm:
        print("[!] Error: Passwords do not match.")
        sys.exit(1)

    if not email or not name:
        print("[!] Error: Email and name are required.")
        sys.exit(1)

    create_admin(email=email, full_name=name, password=password, phone=phone)


if __name__ == "__main__":
    main()
