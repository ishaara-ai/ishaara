"""The evals' own connection to Sarvam. The app's belongs to the server's thread and can't be shared."""

from functools import lru_cache

from sarvamai import AsyncSarvamAI

from sarvam import sarvam_key


@lru_cache
def eval_sarvam() -> AsyncSarvamAI:
    return AsyncSarvamAI(api_subscription_key=sarvam_key())
