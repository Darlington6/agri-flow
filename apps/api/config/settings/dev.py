from .base import *  # noqa: F401,F403
from .base import env

DEBUG = True
ALLOWED_HOSTS = ["*"]
CORS_ALLOW_ALL_ORIGINS = True

# Photos of signed consent forms are saved locally while developing.
CONSENT_PHOTO_UPLOADS = env.bool("CONSENT_PHOTO_UPLOADS", default=True)
LISTING_MEDIA_UPLOADS = env.bool("LISTING_MEDIA_UPLOADS", default=True)
