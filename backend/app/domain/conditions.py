"""Condition AST and Kleene tri-state evaluation.

The whole point of this module: an unanswered question can never silently become a
requirement. Evaluation returns TRUE / FALSE / **UNKNOWN**, and UNKNOWN propagates through
``all`` / ``any`` / ``not`` exactly as in Kleene three-valued logic:

    all: FALSE if any FALSE, else UNKNOWN if any UNKNOWN, else TRUE
    any: TRUE if any TRUE,   else UNKNOWN if any UNKNOWN, else FALSE
    not: UNKNOWN stays UNKNOWN  (never flipped to TRUE)

Nothing here reads the clock, the network, or the environment. It is a pure function of
(condition, answers), which is what makes the engine reproducible.
"""

from __future__ import annotations

from typing import Any, Iterator

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.domain.enums import Op, Truth

# Ops that need a scalar ``value``; ops that need a ``values`` tuple; ops that need neither.
_SCALAR_OPS = {Op.EQ, Op.CONTAINS}
_TUPLE_OPS = {Op.IN_}


class Condition(BaseModel):
    """One node of a condition tree. Exactly one form per node, enforced below."""

    model_config = ConfigDict(extra="forbid", frozen=True, populate_by_name=True)

    all: tuple["Condition", ...] | None = None
    any: tuple["Condition", ...] | None = None
    not_: "Condition | None" = Field(default=None, alias="not")

    field: str | None = None
    op: Op | None = None
    value: Any = None
    values: tuple[Any, ...] | None = None

    @model_validator(mode="after")
    def _exactly_one_form(self) -> "Condition":
        combinators = [n for n in (self.all, self.any, self.not_) if n is not None]
        atom_parts = [
            p for p in (self.field, self.op, self.value, self.values) if p is not None
        ]
        if len(combinators) + (1 if atom_parts else 0) != 1:
            raise ValueError(
                "a condition must be exactly one of: 'all', 'any', 'not', or an atom"
            )
        if combinators:
            if atom_parts:
                raise ValueError("a condition cannot mix a combinator with atom keys")
            for name in ("all", "any"):
                seq = getattr(self, name)
                if seq is not None and len(seq) == 0:
                    raise ValueError(f"'{name}' must contain at least one condition")
            return self

        if not self.field:
            raise ValueError("an atom requires 'field'")
        if self.op is None:
            raise ValueError("an atom requires 'op'")
        if self.op in _SCALAR_OPS and self.value is None:
            raise ValueError(f"op '{self.op.value}' requires 'value'")
        if self.op in _TUPLE_OPS and not self.values:
            raise ValueError("op 'in' requires a non-empty 'values' list")
        if self.op is Op.EXISTS and (self.value is not None or self.values is not None):
            raise ValueError("op 'exists' takes neither 'value' nor 'values'")
        if self.op is Op.IN_ and self.value is not None:
            raise ValueError("op 'in' takes 'values', not 'value'")
        if self.op in _SCALAR_OPS and self.values is not None:
            raise ValueError(f"op '{self.op.value}' takes 'value', not 'values'")
        return self


Condition.model_rebuild()


def _same(left: Any, right: Any) -> bool:
    """Compare loosely so a StrEnum and its string value are equal."""
    return str(left) == str(right)


def _is_absent(value: Any) -> bool:
    return value is None or value == "" or value == () or value == []


def _evaluate_atom(condition: Condition, answers: dict[str, Any]) -> Truth:
    assert condition.field is not None and condition.op is not None
    present = condition.field in answers and not _is_absent(answers[condition.field])

    if condition.op is Op.EXISTS:
        # Existence is always knowable, so this never returns UNKNOWN.
        return Truth.TRUE if present else Truth.FALSE

    if not present:
        return Truth.UNKNOWN

    actual = answers[condition.field]
    if condition.op is Op.EQ:
        return Truth.TRUE if _same(actual, condition.value) else Truth.FALSE
    if condition.op is Op.IN_:
        assert condition.values is not None
        return Truth.TRUE if any(_same(actual, v) for v in condition.values) else Truth.FALSE
    if condition.op is Op.CONTAINS:
        if not isinstance(actual, (list, tuple, set, frozenset)):
            return Truth.FALSE
        return Truth.TRUE if any(_same(item, condition.value) for item in actual) else Truth.FALSE
    raise AssertionError(f"unhandled op {condition.op}")


def evaluate(condition: Condition, answers: dict[str, Any]) -> Truth:
    """Evaluate a condition tree. Never raises for missing answers."""
    if condition.all is not None:
        results = [evaluate(child, answers) for child in condition.all]
        if any(r is Truth.FALSE for r in results):
            return Truth.FALSE
        if any(r is Truth.UNKNOWN for r in results):
            return Truth.UNKNOWN
        return Truth.TRUE
    if condition.any is not None:
        results = [evaluate(child, answers) for child in condition.any]
        if any(r is Truth.TRUE for r in results):
            return Truth.TRUE
        if any(r is Truth.UNKNOWN for r in results):
            return Truth.UNKNOWN
        return Truth.FALSE
    if condition.not_ is not None:
        inner = evaluate(condition.not_, answers)
        if inner is Truth.UNKNOWN:
            return Truth.UNKNOWN
        return Truth.FALSE if inner is Truth.TRUE else Truth.TRUE
    return _evaluate_atom(condition, answers)


def _walk(condition: Condition) -> Iterator[Condition]:
    yield condition
    for child in condition.all or ():
        yield from _walk(child)
    for child in condition.any or ():
        yield from _walk(child)
    if condition.not_ is not None:
        yield from _walk(condition.not_)


def atoms(condition: Condition) -> tuple[Condition, ...]:
    return tuple(node for node in _walk(condition) if node.field is not None)


def referenced_fields(condition: Condition) -> tuple[str, ...]:
    """Every profile field the tree mentions, in first-seen order, de-duplicated."""
    seen: dict[str, None] = {}
    for node in atoms(condition):
        assert node.field is not None
        seen.setdefault(node.field, None)
    return tuple(seen)


def unresolved_fields(condition: Condition, answers: dict[str, Any]) -> tuple[str, ...]:
    """Fields whose atoms could not be decided, i.e. the questions to ask the citizen."""
    seen: dict[str, None] = {}
    for node in atoms(condition):
        if _evaluate_atom(node, answers) is Truth.UNKNOWN:
            assert node.field is not None
            seen.setdefault(node.field, None)
    return tuple(seen)
