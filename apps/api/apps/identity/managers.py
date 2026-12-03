from django.contrib.auth.base_user import BaseUserManager

from .phone import tidy


class UserManager(BaseUserManager):
    """No username, and no password for regular users: they sign up with a
    phone number or an email and authenticate via OTP/magic-link
    (see services.py), never a Django password form. `create_superuser` is the one exception, since
    Django Admin login is password-based and that's an internal ops tool,
    not part of the consumer auth flow (Platform Blueprint, Section 2).
    """

    use_in_migrations = True

    def get_by_natural_key(self, username):
        # The admin login: "+250 788 123 456" finds the same account as
        # "+250788123456" (numbers are stored in E.164, see phone.py).
        return super().get_by_natural_key(tidy(username) if username else username)

    def _create_user(self, phone_number: str | None = None, **extra_fields):
        # An account set up for a farmer by someone who manages it may
        # have neither until a phone number is added.
        if (
            not phone_number
            and not extra_fields.get("email")
            and not extra_fields.get("managed_by")
        ):
            raise ValueError("Users must have a phone number or an email.")
        user = self.model(phone_number=phone_number, **extra_fields)
        user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_user(self, phone_number: str | None = None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(phone_number, **extra_fields)

    def create_superuser(self, phone_number: str, password: str | None = None, **extra_fields):
        # Staff sign in to Django Admin with their phone number.
        if not phone_number:
            raise ValueError("Admin accounts need a phone number.")
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        user = self._create_user(phone_number, **extra_fields)
        if password:
            user.set_password(password)
            user.save(using=self._db)
        return user
