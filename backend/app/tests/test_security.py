from app.core.security import (
    REDACTED,
    constant_time_equals,
    hash_token,
    mint_token,
    redact,
)

_URL_SAFE = set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_")


def test_constant_time_equals():
    assert constant_time_equals("abc", "abc") is True
    assert constant_time_equals("abc", "abd") is False
    assert constant_time_equals("", "") is True


def test_mint_token_is_unique_and_url_safe():
    tokens = {mint_token() for _ in range(50)}
    assert len(tokens) == 50
    assert all(set(token) <= _URL_SAFE for token in tokens)


def test_hash_token_is_stable_and_not_reversible():
    token = mint_token()
    assert hash_token(token) == hash_token(token)
    assert hash_token(token) != token
    assert len(hash_token(token)) == 64


def test_redact_never_returns_the_input():
    assert redact("super-secret") == REDACTED
    assert redact(None) == REDACTED
