# Meanings of Eberban texts

Each line of [`eberban.jsonl`](eberban.jsonl) holds one JSON object. Each object describes one exact text in [the Eberban corpus](../corpus/eberban.jsonl).

There are 603 records for 607 accepted cases. A newer accepted case can have no record yet.

Eberban predicates share their places through chaining. The records name each shared referent and show which places it fills. A semantic tool can compare its own place assignments with the records.

## Who decides

Two language models read each text on their own. No program decided a place. No person checked each record.

The second reading found a wrong place or claim in about 1 of 100 records. It found a smaller fault in about 5 of 100. These faults are corrected.

The readers used version 0.67.5 of the Eberban reference grammar at commit [`f10f86a`][book] and the [dictionary at the same commit][dictionary].

## Reading a record

- `cases` lists the covered accepted case IDs in corpus order. Records follow the order of their first case in the corpus file. A case can appear in at most one record. A text also has at most one record. Rejected cases have no record.
- `text` includes every original character, even a final space. Offsets count Unicode code points from zero. A pair includes its start and excludes its end.
- `en` describes the written meaning. It names every filler shared by places. Only a formal body input used in one place may go unnamed in English. Use “singleton” in English only when the number matters. English number alone says nothing about set size.
- `referents` gives each name a short description and a starting point.
- `predicates` lists occurrences in text order. A repeated word gets another entry.
- `scopes` describes parts that need their own variables or have a different force. Omit it for a simple assertion.
- `erased` lists spans removed by `ra` or `ri`, including the eraser. The parse tree of this repository's `eberban/refgram` pipeline gives their extent. Omit this field when nothing disappears.
- `notes` gives optional objects with a topic in `about` and a short explanation in `note`. Record any uncertainty here.
- `basis` lists the evidence. The written text is `words`, and dictionary entries are `dictionary`. The book uses chapter filenames without extensions, such as `chaining`. The value `syntax` marks a reading based on this repository's `eberban/refgram` pipeline. The value `case` marks the stated purpose of an example.

## Names and scope

A name belongs to one record. Reuse it whenever two places must have the same filler. Different names allow different values but do not require them. Two occurrences of `mi` can describe different groups that include the main speaker.

| Name | Meaning |
| --- | --- |
| `x1` | An atom, such as a list, without a set requirement |
| `s1` | An atom representing a set, including a singleton |
| `u1` | A generic value whose type the text leaves open |
| `q1` | A proposition, a predicate with no explicit inputs |
| `p1` | A predicate taking one or more explicit inputs |

Use a positive decimal integer with no leading zero after each letter. In `referents`, write `[start, description]` or `[start, description, scope]`. Use the start of an entry that supplies the name. If two entries supply it, either can anchor the name. For a proposition shared by `zue` and its operand, both anchors occur in the records. You can also use the first entry of the name's body, including an entry in a nested scope.

The unnamed outer scope holds the first ordinary claim. The first sentence of a paragraph can have an implicit `a`. Give each further claim a scope of kind `claim`, such as `c2`. A paragraph beginning with `po` can start that claim.

Each scope has a `kind` and an `at` offset for its opening word. For a body, use its first word, including any selector. The optional `in` names its parent. On a predicate, `in` names the scope where it applies. Omitting `in` places it at the outer level.

A scope starts on a character other than white space. Its entries and nested scopes start at or after that offset.

| Kind | Name letter | Opening word |
| --- | --- | --- |
| `body` | `p`, `q` | First word of the body, including a selector or `bi` |
| `quote` | `t` | `ca` |
| `aside` | `h` | `da` |
| `form` | `f` | First word of the example |
| `claim` | `c` | `a` or `po` |
| `an`, `al`, `ae`, `ahu` | `c` | The particle named by the kind |
| `zi`, `bi` | `n` | The particle named by the kind |
| `de`, `dei` | `m` | The particle named by the kind |
| `on`, `oni`, `onu`, `oia`, `o`, `ohi` | `d` | The particle named by the kind |

Read ordinary entries together as a conjunction. A local name normally has existential scope there. The list `args` marks formal inputs instead. An annotation or spelling example makes no claim of existence. Merge equivalent witnesses within a positive conjunction. Keep a local witness inside its negation, definition, quote or predicate body.

A predicate supplied by equivalence gets a scope of kind `body` under its own name. The list `args` gives its inputs in order. For a proposition this list is empty. The receiver can use the body with different inputs or contexts. The outer sentence makes no separate claim that the body holds.

A predicate shared by value can lack a body. For example, `va` can share the proposition in A. With `via`, the following expression instead defines the proposition.

## Places and operations

Each entry gives the exact `word` and its span `at`. Use `E`, `A`, `O` and `U` for the original places that exist. Each value is a referent name. Selectors change how places connect. They leave these labels unchanged.

| Member | Type | Use |
| --- | --- | --- |
| `word` | String | Exact text of the entry |
| `at` | Pair of offsets | Start and exclusive end of `word` |
| `E`, `A`, `O`, `U` | Referent name | Filler of that place |
| `in` | Scope name | Scope where the entry applies |
| `end` | Offset | Exclusive end of the whole phrase |
| `role` | String | Special use, such as `binder` or `head` |
| `from` | Offset | Start of the binder |
| `resume` | Offset | Start of the resumed entry |
| `target` | Offset | Start of the referenced entry |
| `apply` | Predicate or proposition name | Value applied at this entry |
| `property`, `defaultA` | Predicate or proposition name | Naming or binding property, or default on A |
| `result` | Proposition name | Resulting proposition of `zue` |
| `items` | Array of referent names | Members or source sets in order |
| `value` | String | Exact numerical value |
| `open` | Boolean, only `true` | Mark that the full signature is unknown |
| `attempt` | Place letter | Requested place with a conflict |
| `focus` | String | Focus marker |
| `modifier` | String | Unknown transformation on the entry |

Entry spans follow text order without overlap. The character before a phrase's `end` is part of the phrase and must be other than white space.

Follow the tree from the right. Ordinary sharing passes the selected place to the first exposed place on the right. A vowel ending normally selects A on a root. A final n, r or l selects E. A CCV root or a root ending in i takes a predicate at A. Particles follow their own entries. See [Chaining][chaining] and [Explicit binding][binding].

Keep all known places, including those hidden when the consumer needs fewer inputs. Select the exposed places first. Use the order given by SI when present. An assertion consumes no inputs, sharing consumes one, and a predicate place consumes its required arity. Name every remaining witness, even a hidden proposition. If the source supplies too few places and gives no rule, describe the gap in a note.

Apply the current default property to each hidden place without a binding. The fallback is `mai`. A place passed out carries its default with it. Close hidden places existentially before applying `bi`. Leave automatic defaults and the implicit context out of entries. Sharing passes the context along. An explicit context operation still gets its written places. See [Default arguments][defaults].

For a short negation, put just the transformed predicate in a `zi` scope such as `n1`. Its hidden witnesses stay outside. A `bi` scope includes the affected chain, bindings and local witnesses. A place received from outside keeps its outer name. See [Predicate transformations][transformations].

- A compound has one entry. The book gives `etiansa` an eater and food in [Chaining][chaining]. See [Compounds][compounds].
- Consecutive borrowings form one predicate up to a boundary. Include a terminating `be` in its span. Their intrinsic meaning is undefined. See [Borrowings][borrowings].
- Set `open` to `true` when the full signature is unknown. Give only supported places and explain the evidence. Never invent extra places from an English gloss.
- A local `ke` before `be` has role `binder`. A use has `from` pointing to that binder's start. Record `bo ke` together with role `assign`. Unassigned KI has role `unassigned` and is false.
- A resumed verb repeats the places of the same instance. Its `resume` points to the earlier start. The entries agree on the places they both give. The spelling can differ. Count the relation once.
- A number includes the written terminator. Give its exact numerical `value` as a string. The terminator determines the places. An omitted terminator means `jie`.
- For every PE form and for `ca`, give the opener in `word` and `at`. Add `end` for the exclusive end of the whole phrase. Use the last included word when the closer is absent.
- Conjoined `pe` items share the exposed places. For `peo`, `items` names the members in source order. A member can itself be a set.
- Give `za` the bearer in E and the namer in A. Its `property` names the body used for naming.

### Inputs, transformations and mismatches

Use `role` for special uses of a word. Each KI or GI in an argument list gets a `binder` entry. A BA there has role `skip`. Its slot remains visible even when the body ignores it. Elsewhere an `inline` BA adds and uses an input. An `assign` entry with `bo` or `boi` spans both the particle and the assigned word.

The field `apply` names a predicate used with the indicated places. A proposition takes none. With `zu` or `zui`, show the applied predicate separately from the variable holding it. For `ze`, `zei` or `zeu`, put `target` on the operand and give the earlier predicate's start. The particle `zei` looks for the latest compound that contains the operand. Give the operand role `missing` if there is no match, as with `ban` in `a mi dona zei ban`. Show the places tested for a match. Under `zeu`, E tests the earlier context.

For `zai`, E holds the name itself and `property` identifies the naming property. For `zue`, record the new E and A on the prefix. Its `result` is the original verb's proposition. This proposition applies A to E. A formal input already fixed by the receiver keeps the outer name in `args`. The same convention shows a common event supplied to several tense relations.

For an unknown transformation, give its operand role `modified` and put the prefix in `modifier`. The recorded places then belong to the transformed expression. A note describes any unknown link to the operand.

A parse can request a missing place, a predicate in an atom's place, or an atom in a predicate's place. Mark the requested place with `attempt` and explain the conflict in a note. The entry always includes the place named by `attempt`. If no other binding fills it, put the proposed filler there, as in `sai dona mo`. If a sharing binding already fills it, keep that filler. In that case, put the incompatible equivalence in `property`. A missing place appears only where the attempted connection needs it. Use an ordinary shared name when two atoms compete for one place, as when a speaker is also a quote. An attempt adds no place to the dictionary definition.

An open signature can have no recorded places. A spelling alone need not suggest an arity. A note gives the evidence when the record shows a possible signature. Unknown truth differs from a failed test of an unassigned variable.

### Groups, time and numbers

For `pea`, `items` lists the source sets. Take one distinct member from each. For `peu`, it lists the elements in order. For `peho`, it lists the predicates themselves. Empty `pe` is true. A resumed group can repeat inner entries. Read each written quotation locally, even when it resumes an earlier one. See [Enumeration][enum].

The unrelated bindings `vi` and `fi` add conjuncts without sharing a place. With `voi` and `foi`, the adverb takes the modified relation as a proposition. Keep further bindings outside its body, as in the book's examples. The same place names connect them across the boundary. See [Adverbs and prepositions][adverbs].

A numerical string can use decimal digits, a decimal point, a leading minus sign and a power of ten written with `e`. A colon between two integers gives their exact ratio. For example, `47:15` represents 47 divided by 15. Keep the written value even when a cardinality makes no sense. See [Numbers][numbers].

## Force and boundaries

A definition has a scope such as `d1`. Its kind is the opening particle. Give the defined word role `head` and list the formal places in `args`. With `on`, the body defines the head in the caller's context. Without an argument list it exports the leftmost predicate's places. With `oia`, `defaultA` names the new default property. Neither use asserts an instance.

A grammatical quote has an outer text value. If predicates survive inside, a `quote` scope such as `t1` starts at the same opener. Every entry between that opener and its `end` belongs to the quote scope, directly or through a nested scope. The opener belongs to the surrounding scope. Its `end` reaches at least the full end of every entry in the quote. Read its sentences locally. Treat word, family, spelling, sound and foreign quotes as whole predicates. Their contents have no separate entries. The same rule covers the skipped quote `coi`. See [Quotes][quotes].

An `aside` scope such as `h1` holds the text between `da` and `dai`. A `de` scope such as `m1` holds an interjection with open roles in `args`. In both, `host` points to the annotated word's start. When that word has an entry, the annotation scope has the same parent as the entry. A prefix such as `di` appears in `focus` on that word. Annotations leave the surrounding claim unchanged.

Erased material supplies no active predicates or referents. A pure spelling example can have a `form` scope such as `f1`. Show the places of its possible implicit assertion there. A single word alone does not establish this use. Use the case purpose to distinguish an example of spelling from an assertion. A text without surviving words has empty `referents` and `predicates`.

### Other sentence types

Use the opening particle for a special sentence's scope kind when the table lists it. A question with `o` defines the predicate for answers. A separate answer text supplies no earlier definition. A definition with `oni` captures the present context. The particle `onu` combines `on` with `nu` to enable the resulting axiom. An `ohi` scope imports definitions and enabled axioms. The `an` scope has a new context input. The `al` scope gives the requested content. The `ae` and `ahu` scopes show the content under starters with no defined speech act. See [Sentences][sentences].

A namespace prefix and its word share one entry. The role `namespace` identifies the destination of an import. For `nu`, `ni`, `no` and `noi` sentences, give the operand the role `enable`, `disable`, `extract` or `extractAll`, respectively. The NI sentence needs no scope of its own. These uses supply no ordinary predicate arguments. A language flag alone has English but no predicate entries.

A `dei` tag follows the same convention as a `de` interjection. A `host` can also point to a word without an entry, such as `bi` or an explicit `a` starter. In `focus`, join a scope prefix and its marker with a hyphen. Describe focus on a starter or closer in English. See [Annotations][annotations].

A `ra` with nothing to erase adds no span. An outer erasure includes any erasures inside it. Each erased span ends with its eraser. Its edges have no white space, and it never overlaps an active entry's word span.

## Comparison

Match entries by span and compare each place after a consistent renaming within the record. Compare the scope tree and the order of formal inputs too. A missing body differs from a body with zero inputs. An open signature supports comparison only on the recorded places.

`node tools/check-fixtures.js` checks the format, offsets, references and the listed cases against the corpus. The records supply the readings.

## Three complete records

The cat property selects the members of the set.

```json
{"cases":["eberban.chaining.mi-dona-tcu-mian"],"text":"mi dona tcu mian","en":"Speaker s1 likes s2, the set of all cats (p1).","referents":{"s1":[0,"speaker"],"s2":[3,"all cats"],"p1":[8,"being a cat"],"s3":[12,"singleton under test","p1"]},"scopes":{"p1":{"kind":"body","at":12,"args":["s3"]}},"predicates":[{"word":"mi","at":[0,2],"E":"s1"},{"word":"dona","at":[3,7],"E":"s1","A":"s2"},{"word":"tcu","at":[8,11],"E":"s2","A":"p1"},{"word":"mian","at":[12,16],"E":"s3","in":"p1"}],"basis":["words","chaining","dictionary"]}
```

The apple stays outside the short negation.

```json
{"cases":["eberban.zi-bi.mi-zi-bure-meon"],"text":"mi zi bure meon","en":"Speaker s1 and apples s2 exist. It is false that s1 eats s2.","referents":{"s1":[0,"speaker"],"s2":[6,"apples"]},"scopes":{"n1":{"kind":"zi","at":3}},"predicates":[{"word":"mi","at":[0,2],"E":"s1"},{"word":"bure","at":[6,10],"E":"s1","A":"s2","in":"n1"},{"word":"meon","at":[11,15],"E":"s2"}],"basis":["words","transformations"]}
```

The long negation includes the existence of the apple.

```json
{"cases":["eberban.zi-bi.mi-bi-bure-meon"],"text":"mi bi bure meon","en":"There is a speaker s1. It is false that there are apples s2 that s1 eats.","referents":{"s1":[0,"speaker"],"s2":[6,"apples","n1"]},"scopes":{"n1":{"kind":"bi","at":3}},"predicates":[{"word":"mi","at":[0,2],"E":"s1"},{"word":"bure","at":[6,10],"E":"s1","A":"s2","in":"n1"},{"word":"meon","at":[11,15],"E":"s2","in":"n1"}],"basis":["words","transformations"]}
```

[book]: https://github.com/eberban/eberban/tree/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram
[dictionary]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/dictionary/en.yaml
[chaining]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/logic/chaining.md
[binding]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/logic/explicit_binding.md
[defaults]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/logic/default.md
[transformations]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/logic/transformations.md
[compounds]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/grammar/compounds.md
[borrowings]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/grammar/borrowings.md
[enum]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/grammar/enum.md
[adverbs]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/grammar/adverbs.md
[numbers]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/grammar/numbers.md
[quotes]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/grammar/quotes.md
[sentences]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/logic/sentences.md
[annotations]: https://github.com/eberban/eberban/blob/f10f86a05f0d95d60e9cb7ffc7b7d7505c13ba99/books/refgram/src/grammar/annotations.md
