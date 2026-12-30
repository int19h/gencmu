# Meanings of Lojban texts

The Lojban records in this folder describe what Lojban texts of the corpus mean. A person or a program can compare the output of a semantic tool with a record. No parser test reads the records.

The Lojban records cover five groups of texts. They cover *Alice's Adventures in Wonderland*, examples of *The Complete Lojban Language* (CLL), short real texts, the muplis phrases, and a third of the chat texts. The other Lojban texts of the corpus have no records yet. See [Files](#files).

This document describes the Lojban format. The present Lojban records do not use the member `undecided` or the sense `foreign`.

The Eberban records are in [`eberban.jsonl`](eberban.jsonl). See the [Eberban format](format-eberban.md).

## Two meanings

A text can have two meanings, and a record keeps them apart:

- The written meaning is what the words say under the grammar, with the brackets of the corpus case. It includes odd results of a missing or wrong word.
- The intended meaning is what the author wanted to say, where that differs.

A semantic tool starts from the written meaning.

## Who decides

A reader decides each meaning and each target. No program does this, because no parser is the authority for a meaning.

The readers of these records were language models, and a person did not check each record. A second reader read every record again and corrected it. The second reader found a wrong relation, a wrong target or a missing repair in these shares of the records:

| Records | Share |
| --- | --- |
| *Alice* | 8 of 100 |
| CLL | 2 of 100 |
| Short real texts | 16 of 100 |
| muplis | 14 of 100 |
| Chat texts | 29 of 100 |

The chat texts have the largest share, because a reader must find the sense from the other lines of the chat. The share counts only records that the first reader completed.

All these faults are corrected. Nobody read the records a third time, so some faults can remain.

The member `undecided` with the value `true` says that no reader decided this yet. It stands in two places:

- A record with `undecided` has only `cases`, `text` and `part`. The text has no meaning on record.
- An entry of `refs` with `undecided` has only `word` and `at`. The word refers to something, or it can do so.

## Files

`KIND.jsonl` holds one JSON object on each line, and each file has one kind of text:

- `alice.jsonl` has *Alice's Adventures in Wonderland* in the translation by la .xorxes. It covers the cases `corpus.alis.*`, the earlier version in `corpus.camxes.1979` to `corpus.camxes.2791`, and `cll.chrestomathy.alice01`.
- `cll.jsonl` has the texts of all other cases `cll.*`. They are the examples of CLL 1.1, some variants of them, and four texts of the chrestomathy, which is an appendix of later editions.
- `cll-1.0.jsonl` has the examples in `corpus.camxes.351` to `corpus.camxes.1978` whose exact text no Lojban case `cll.*` has. Some of them also stand in CLL 1.1. Some differ from a text in `cll.jsonl` only in a pause or a mark, and some are only a piece of an example.
- `real.jsonl` has the short real texts: all cases `real.*`, and real sentences that other tests use.
- `muplis.jsonl` has the cases `muplis.18.*`. 34 very short texts of muplis, such as `mi sipna`, have their record in `chat.jsonl`, because people also wrote them in chats.
- `chat.jsonl` has texts from the chat of the #lojban channel, from `corpus.camxes.2792` on. It covers two kinds: texts with a word that refers to something, such as `ri` or `ko'a`, and other texts of at least 8 words, counted by the spaces. The shorter chat texts have no records yet.

One record serves all Lojban cases that share a text. So a record in `cll.jsonl` can also name cases `corpus.camxes.*` or cases from other tests. The corpus files do not name the records.

`node tools/check-fixtures.js` makes sure that each record names existing cases, that its text is the text of these cases, and that each offset is right. For a passage, it compares the same part of each case that the record names. For a whole text, it also finds each missing Lojban case with that text. It also checks which targets have the mark `guess`.

## Members of a record

| Member | Meaning |
| --- | --- |
| `cases` | The ids of all Lojban cases with the same full text. Always present. |
| `text` | The text, or the passage of a long text. Always present. |
| `part` | For a passage: its start and end in the text of the case. |
| `sense` | Only for a text without a meaning in Lojban. See below. |
| `en` | The written meaning in English. |
| `intended` | The intended meaning: `en`, `text` with the repaired Lojban, and `change` with the wrong or missing word. |
| `readings` | More readings that the grammar and the context leave open. |
| `pipelines` | The written meaning in pipelines that group the text differently: `pipelines` and `en`. |
| `refs` | The words that refer to something else in the text or outside it. |
| `notes` | Points where a careful reader can go wrong: `about` and `note`. |
| `basis` | Where the meaning comes from. |
| `source` | The translation or the original that the reader used. It is present only where the source record of the case does not name it. For a chat text, it is the place in the chat log, as "Lines of a chat" below describes it. |
| `unsure` | A question for another reader. The rest of the record then gives the preferred reading. |
| `undecided` | No reader decided the meaning yet. See "Who decides" above. |

`cases`, `readings` and `basis` are lists of strings. `refs`, `notes` and `pipelines` are lists of objects. In an object of `pipelines`, the member `pipelines` is a list of names, and `en` is a string.

A member that has nothing to say is absent. Each text member has at least one character that is not a space.

Some cases of a record can accept the text while others reject it. `en` is then the reading of the cases that accept it. An entry of `pipelines` has another reading for the pipelines that it names, and `en` holds for the others.

If all cases reject the text, the record has no `en`, because the text has no written meaning. If its sense is clear, it has `intended`. If a test shows only that a rule rejects the text, a note gives the reason, and that note is enough. The reason comes from the grammar of the pipeline and from small variants of the text. For example, if the note says that `ku` is necessary, the same text with `ku` parses. A case can also start or end in the middle of a sentence or a quotation. If the piece alone has no repair, a note says where the rest stands, or that a line break cut the example. A note also says what the text is, if it only lists some words.

### `intended`

`text` is the Lojban as the author meant it. For a whole text, it parses in the pipeline of the case. If the cases have several pipelines, at least one of them reads the repair. A passage alone does not always parse. `en` and `change` are always present. If no repair is certain, there is no `text`, and `change` names the fault.

To test the repairs of a long text, put each `text` in the place of its passage, and parse the whole text of the case. A passage without a repair stays as it is. If the repair is complete, the whole text must parse. If it is not complete, the text can parse too, because a text with an uncertain meaning can have correct grammar.

The repair changes only what is wrong. A word that the dictionary does not have, and that is a slip for a near word, is such a change. `en` then keeps the word as it stands, in quotation marks. If the slip is clear, `intended` has the repaired word.

A book about the language shows some mistakes on purpose. The purpose decides about `intended`:

- If the speaker of the example means another sense, `intended` has the correct sentence. For example, CLL 12.10 shows "Jack is a blue eye" as a wrong way to say that Jack has one. The same is true if the book shows a sentence as an attempt or a translation that fails.
- If the book only shows what the changed words mean, there is no `intended`, because that sense is what the sentence is for. An example is `cll.5.126.c5e12d11`, which leaves out a closing word.
- If the book shows nonsense on purpose and gives no correction, a note says so.

An example can also have marks that are no Lojban. `[ku]` shows a word that one can leave out. Others are a question mark, or a comment in English. If all cases reject the text for such a mark, the record has only `intended`. Its `text` has the example without the marks, and it normally keeps the words inside the brackets. If the example itself is wrong too, `text` also corrects that. `change` names the marks and each correction. If no repair is known, there is no `text`, and `change` says why. If a line gives one example twice, `intended` can have one copy or both.

A long text can have its faults in a few passages only. If a case accepts the long text, a passage without a fault can have `en` and no `intended`. If all cases reject it, the `change` of such a passage starts with "This passage is unchanged." It then gives the starts of the passages with a fault, or it names the passages that make the pipelines reject the text. If the repair is complete, `text` repeats the passage, except for line breaks. If the repair is not complete, `text` can be absent, and `change` can explain only the first fault.

The lines around a chat text can show what the author meant. A later line of the same person often repeats the text with one change:

- If the change repairs a slip, the record has `intended`, with `context` in `basis`. The same is true if a later line only names the correct word.
- If the person only changes their mind or picks other words, the record has no `intended`.
- If two correct words are near the wrong one, the lines around the text decide between them.

`en` follows the brackets of the pipeline, also where the author meant other brackets. These faults are common, and each one needs `intended`:

- An abstraction without `kei` and `cu` takes the next predicate into a tanru. So `le nu mi sipna cu xamgu` has a predicate, but `le nu mi sipna kei xamgu` is only a description.
- The words `la`, `le`, `lo` and a number take all predicate words up to `cu`. So `la jbovlaste mo` is one name, and the text has no predicate. `en` is then a phrase, and `intended` has the sentence with `cu`.
- A number before a predicate word makes a description. So `so'e cuxna` is "most of the ones that choose".

### Offsets

An offset counts code points from 0, as `at` does in a corpus case. A pair `[start, end]` excludes the end. The start is smaller than the end, and the end is not larger than the length of the text. A dot at the start or the end is not a part of a word or a target. The offsets of `refs` count in `text` of the record, and `part` does not change them. Only `to` in an entry with `in` counts in the full text of the case that `in` names. The spans in the tree of jbotci 0.2.0 count code points too.

### `en`

The sentence is natural English that stays close to the words. These rules say what the English form does and does not claim:

- The simple present stands for a sentence without a tense. A past or a future form appears only where the text has one. So `pu`, `pu ku` and `pu zu ki` give a past form, and `ba` gives a future form.
- An article with a singular or a plural noun claims no number. Numbers appear as words, such as "exactly two", "at least one" or "every". Digits can stand in decimal numbers, measures, times, dates and the numbers of chapters or rules. A formula has digits and signs, such as "n = 2 + 2". The same is true for a number in an example about numbers, so `pa re ci` is "123". An outer number is exact, also without the word "exactly".
- The word "the" translates `le`, and also `lo` where English needs it.
- Square brackets hold what the text leaves out and English needs. They start with a generic word: `[someone]`, `[something]` or `[somewhere]`. If the context gives the value, it follows after a colon, as in `[someone: Snow White]` or `[someone: I]`. The verb agrees with the generic word. So a program gets the written meaning when it removes the part after the colon. A record with such a value has `context`, `original` or `translation` in `basis`.
- Parentheses hold indicators and other asides, such as "(I am happy:)". A wish, a duty or a request with a plain English verb uses that verb.
- The word `dai` gives a feeling to another person, and the context says who. In a chat this is mostly "you". In a story it is a person of the story, in square brackets, as in "([Someone: Alice] complains:)".
- The words `ju'a nai` have the fixed form "(I say without claiming:)". The speaker says the sentence and does not claim it. In muplis, such a sentence introduces the things that the next one speaks about.
- Capital letters show the stress of `ba'e`.
- Double quotation marks hold Lojban quotations. If the text speaks about the words themselves, they stay in Lojban. A word after `zo` always stays in Lojban.
- The quotation marks and the capital letters help a person, and a program uses `refs` instead. An inner quotation can have single marks, and a quotation can start in one record and end in another. A quoted list, a foreign text or a word after `zo` can stand without marks. A letter word can also be a pronoun in the English.
- A person is "they", "that one" or a name, because the text gives no gender. In a published story, a character can have the pronoun that the story gives. So Alice is "she".
- If the common English form of a name is certain, the sentence uses it. Otherwise the name keeps its Lojban spelling.
- A tanru gets an English phrase that is as open as the Lojban. If the phrase must choose, a note says so.
- If a sumti fills a place that the definition gives to another kind of thing, `en` says what the place says. `intended` has what the author meant. For example, `le re verba cu se krixa` is "the two children are cried out by [someone]" in `en`. In `intended`, it is "the two children cry out". A word with a fixed note about `place` is the exception. If the same English fits both senses, there is no `intended`.
- Some places take an event, a property or a fact, such as the second place of `djica`, "want". If an object stands there, `en` says so with "as an event", "as a property" or "as a fact". So `do djica ri` is "you want it as an event" in `en`, and `intended` has "you want it" and `tu'a ri`.
- A sumti after the last place of the definition has no place. `en` names its place by the number, as in "third place the two sides". The record has `intended` only if the author means another reading.

Some words are easy to misread. The table gives the rule for each one:

| Lojban | Rule |
| --- | --- |
| `mi broda je do brode` | A sumti before connected predicates belongs to each of them (CLL 14.9). The terms before the later predicate fill its next places, also with `cu` after them. Here `mi` and `do` are the first two places of `brode`. If no sumti stands before the first predicate, the later terms start at the first place. |
| `te broda be fi do` | A place tag after `se`, `te`, `ve` or `xe` counts the changed places. Here `do` fills the first place of `broda`. |
| `broda co brode` | The word before `co` is the main word. The sumti after `brode` fill the places of `brode`. |
| `broda na je nai brode` | The word `na` before a connective denies the first part. Here the sense is "neither". |
| `na'e ca ka'e broda` | The word `na'e` before a tense covers the whole tense (CLL 10.18). |
| `.ei nai` | The speaker feels no duty. It does not say that the thing is wrong to do. |
| `mi citka so'oi cafne` | Only the clause after `so'oi` is a claim, and the rest is its subject. Here the sense is "it happens often that I eat". |
| `broda semau ko'a` | The sense is "more than it-1". The sumti after `semau` is the smaller one. |
| `lu broda li'u .ui` | An indicator after `li'u` belongs to the speaker and not to the quotation. |
| `broda sei brode` | The sentence after `sei` is an aside with its own predicate. |
| `zi`, `za`, `zu` | They are distances in time and not in space. So `pu zi` is "a short time ago", and `ba zi` is "soon". |
| `cy no cy pa` | A number and a letter word, or two letter words, make one string if no `boi` stands between them (CLL 17.9). Here the string is the one variable "c0c1". With `cy no boi cy pa`, there are two. |
| `no vy. broda` | The number and the letter word make one number, so this is a description and not a sentence. With `no boi vy. broda`, it is a sentence about V. |
| `da broda .i da brode` | A bare `.i` ends the scope of `da`, so the second `da` is a new "something". With `.i je`, the scope goes on (CLL 16.14). |
| `mo'u broda` | The event is at its natural end, so the sense is "finishes". It is not "completely". |
| `broda co'u le nu brode` | A word of ZAhO before a sumti has two standard senses, and the use of the author decides. In CLL 10.12 up to edition 1.2, the main clause happens at that phase of the event in the sumti. So `co'u` is "at the point where it stops", `ba'o` is "after it is over", and `pu'o` is "before it begins". The language committee, the BPFK, reversed this on 24 May 2004, and the community edition of CLL teaches that sense from 1.3 on. There the main clause has the phase, at the time of the event in the sumti. So `co'u` is "until", and `co'a` is "from that on". Neither sense is a slip, so neither one needs `intended`. If the author uses the sense of 2004 and a case is in `lojban/cll`, a note says so. If nothing decides, a note gives the other sense. |
| `mi broda .ije ba bo do brode` | A tense on a connective is relative to the first part, also with `pu` and `ca`. Here the second event is after the first one, and nothing says that it is after now. |
| `ro da na broda` | The word `na` before the predicate denies the whole sentence (CLL 15.2 and 16.11). So this is "not everything brodas". The word `naku` counts at its own position. |
| `di'u`, `la'e di'u` | The first is the piece of text, "that utterance". The second is what the text means or describes (CLL 7.4). |
| `go'i` after a sentence with `na` | The word repeats the whole sentence, also its negation (CLL 15.9). |
| `.iu nai` | The feeling is hate or dislike, and not only a lack of love. |
| `traji fi ti fo ta` | The third place is the kind of the top, such as "the most" or "the least". The fourth place is the set, "among those". |
| `ni'o` | A new subject starts, and the English has "(New subject:)". Two or more of these words in a row start a larger part, and the English has "(New part of the story:)". |

- A letter word that stands for something is a capital letter. It is the letter of the Lojban word and not of an English one, so `jy` is "J" and `vy` is "V". Two letters stay together, so `cycy` is "CC". A word with `bu` has the first letter of the word, as in "K-bu" for `ka bu`. If the word before `bu` is a predicate word, the letter alone is enough. A letter without an assignment stays small, such as "x" for `xy` in a formula.
- A word that `si`, `sa` or `su` erases does not stand in the English. A note about `erasure` says that words are erased.

### Words without a meaning

In some texts, the content words have no meaning, but the structure has one. The words are `broda` to `brodu`, or made-up words such as `gotxi`. Such a text has `en` like each other text. Real words keep their usual English.

A made-up word stays as it is, and the English uses it as a noun or a verb. Only an "s", or "-ing" after a hyphen, can follow it. The table shows each form:

| Lojban | English |
| --- | --- |
| `mi broda do` | I broda you. |
| `broda` | [Something] brodas. |
| `mi pu broda` | I did broda. |
| `mi ba broda` | I will broda. |
| `mi ca'o broda` | I am broda-ing. |
| `mi na broda` | I do not broda. |
| `le broda` | the broda |
| `mi broda do ti ta` | I broda you, third place this, fourth place that. |
| `mi broda fi ti` | I broda, third place this. |
| `mi se broda do` | I am in the second place of broda, first place you. |
| `le te broda` | the one in the third place of broda |
| `lo broda be do bei ti` | one that brodas you, third place this |
| `broda brode` | a broda-brode, or: [something] broda-brodes |
| `broda brode bo brodi` | a broda-{brode-brodi} |
| `broda je brode brodi` | a {broda and brode}-brodi |
| `broda co brode` | a brode-broda |
| `broda co brode do` | [something] brodas, of the kind that brodes you |
| `broda zei brode` | broda-zei-brode, which is one word |
| `ti broda cei brode` | This brodas, from here on "brode". |

These rules explain the table:

- The first place is the subject of the verb, and the second place is its object. Each other place has its number, because no word such as "to" or "with" is certain.
- A number always counts the places of the word without `se`, `te`, `ve` or `xe`.
- The noun is what fills the first place.
- Hyphens join a tanru, with the modifier first. A tanru groups from the left. Braces show each other grouping, and also a part with a connective.
- A made-up name is a name with a capital letter. A quotation of random letters stays the same.
- An assigned `broda` refers to its target, so it has an entry in `refs`. A `broda` without an assignment has none.

A structural twin is a text of this kind. Made-up words replace the words of a text that the corpus does not hold, and [the shared tests](../README.md#structural-twins) explain how. Its record gives the sense of the structure and says nothing about the sense of the original. For `ra`, a made-up word does not help a reader to choose, so a note says so.

### `refs`

An entry has `word`, its place `at`, and one of these:

- `to` and `target`: the place and the words of the target. With `in`, the target is in the text of that case. This is another case, or an earlier or later passage of the same one.
- `outside`: no single piece of one case that the word can point at holds the target. The string describes the target. An example is a poem that stands in several cases.
- `guess` with the value `true`, together with one of the two forms above: no rule of the language fixes this target. The entry has the best guess of a reader from the context. A tool that resolves references cannot find this target by a rule, so an unresolved word is a right result there.
- `none`: the word has no target, and the string gives the reason, such as a variable without an assignment. A word such as `ko'a` or `fo'a` without an assignment has this entry too.
- `undecided`: no reader decided the target yet.

The record lists these words:

- `ri`, `ra` and `ru`
- the series of `ko'a`, `vo'a`, `go'i` and `di'u`, which includes `dei` and `do'i`
- `ke'a`, `no'a` and `nei`
- letter words
- a repeated `da`, `de` or `di`
- `broda` to `brodu` after an assignment with `cei`

The number after such a word, as in `rixire` or `xy. boi xi pa`, is not a part of `word` and `at`. The word `ce'u` has no entry. A word that the text only mentions has none either, such as a word after `zo` or between `lo'u` and `le'u`. A word between `lu` and `li'u` refers like each other word.

This list alone decides which entries with a target have `guess`: `ra`, `ru`, `go'a`, `go'u`, `de'u`, `da'u`, `de'e`, `da'e` and `do'i`. These words point back or forward without a fixed distance (CLL 7.4 and 7.6). For two of them, CLL 7.6 gives a limit. If the speaker also uses `ri`, `ra` is not the last sumti. If the speaker uses `ra`, `ru` goes further back than `ra`. If the author clearly means something else, a note about `reference` says so.

Two entries of a record never have the same `at`. The first `da` of its scope gets no entry. A letter that names itself gets none either. The same is true for a word that opens or closes a foreign quotation, and for a part of a longer word. A string of two or more letters, such as `by cy`, is one variable (CLL 17.9), so it has one entry for the whole string. A string with an indicator or another free word inside has one entry too, from its first letter to its last one. If a missing `boi` puts a letter word and a number into one string, the entry of the letter word stays, because it serves `intended`. A letter that names itself has no entry there either.

A target that is a sumti starts at its first word and has each phrase with `be`. It ends before its first relative clause or relative phrase, such as `poi` or `pe`. The target of `ke'a` ends there too. A clause inside the sumti, as in `le noi blabi ku'o gerku`, does not end it.

The target of `go'i`, `di'u` and the other words of their series is a sentence. It has the predicate with `na` and the tense, and each term before and after it. These parts do not belong to it:

- `.i`, and a connective, an indicator or a topic with `zo'u` in front of the sentence
- an address or a clause with `sei` before or after the sentence. Between two parts of the sentence, it stays.
- the `lu` and `li'u` around the sentence. A quotation inside the sentence keeps its own.
- a later part of a connected predicate, if the word itself stands in that part

Some words at the edge can be a part of the target or not, so a comparison must allow for them. In front, these are a number such as `pamai` or the word `ba'e`. At the end, they are an indicator or a closing word such as `kei` or `ku`.

These rules decide which words are the target:

- If `.i ja`, `.i jo` or `.i ju` joins two sentences, both are the target of a `di'u` after them. The same is true for a `di'e` before them. A `go'i` after them has only the last one. After `.i je` or a bare `.i`, `di'u` has only the last sentence too. This is a choice of these records, and not a rule of the CLL.
- The words around `di'u`, `di'e` or `de'u` can clearly speak about several sentences, such as a whole speech or a whole poem. The target is then all of them, and it can start with the address of the speech.
- If `goi` assigns a letter word, the target is the sumti that it names (CLL 17.9). Without an assignment, the CLL allows the most recent sumti that starts with the letter. These records take the last phrase before the word that names the thing meant. Another letter word is not a target, except for a variable without a name.
- A letter in a formula is a variable without a name, and so is a string such as `cy no`. Its first place in the text has `none`, because the text introduces it there. Each later place has the first one as its target. Different subscripts make different variables, so `xy.boixipa` and `xy.boixire` each have their own first place (CLL 18.13).
- If `goi` or `cei` assigns one of these words, the word has an entry there too. The target is what it now stands for. In `ke'a goi ko'a`, the target of `ko'a` is the word `ke'a` alone. That word has its own entry.
- The target of `go'i` is the earlier sentence before any part of it is replaced.
- A word after `toi` skips the words in the brackets, because the text around the brackets does not see them (CLL 19.12). A word inside the brackets can point out of them.
- For `dei`, the target is the current utterance (CLL 7.4). This is mostly the sentence that holds it. In a remark with `sei` about a quotation, it can be the quoted sentence. If the utterance goes through several cases, such as a whole book, the entry has `outside`.
- For `no'a`, the target is the whole clause around its own clause, so it contains `no'a`.
- For a repeated `da`, `de` or `di`, the target is the first one alone, without its number.

A later `da` after a bare `.i` is a new "something", so it gets no entry. If the sense clearly goes on, `intended` has the connected reading, and a note about `scope` names CLL 16.14. For `ke'a` the target is the described sumti up to its relative clause. If the clause stands inside the sumti, the target is the whole sumti. In `corpus.camxes.2323` and `corpus.alis.full-alice.09`, one `ke'a` stands for `ce'u` in a clause with `ka`. Its target is the sumti that has the property. If `goi` gives a word its target, as in `la alis goi ko'a`, the target stops before `goi`. For `nei` the target is the smallest sentence or clause that contains it, so `le nei` is the first place of that clause. If `le nei` is itself that first place, it points at itself, and a note says what a reader takes. If `nei` is the only predicate of its clause, as in `le nu ca nei`, it cannot name that clause. The target is then the clause around it, and a note says so. In example 7.43, the CLL gives the main sentence as the target, and the record follows the book. For `vo'a` the target is a place of the clause that contains it. If that clause gives no target, the target is a place of the outer sentence. If both readings are possible, a note about `reference` gives the second one.

### `notes`

`about` names the topic, so that a program can select, for example, all texts with a point of scope. These are the topics:

- Grammar: `abstraction`, `connective`, `erasure`, `grouping`, `place`, `quote`, `spelling`.
- Logic: `math`, `negation`, `quantifier`, `reference`, `scope`, `tense`.
- Words: `attitude`, `idiom`, `name`, `tanru`, `word`.
- Sources: `context`, `translation`.

A note is one or two sentences in simple English, and at most four. A record has no note for what the English and the brackets already show.

A note about a compound that the dictionary does not have also has two more members. `word` is the compound, and `parts` lists the source word of each rafsi. The note "The English follows its parts" says that nothing else gives the sense. If the word stands in the English itself, the note says "It stands as a name here" or "Its parts give no clear sense here". If the reading is a guess, the note says so. If the guess decides the sense of the sentence, the record has `unsure`.

A compound of an older book can have a rafsi that belongs to another word today, such as `mat` in `nalmatma'e`. `en` then follows the dictionary of today. `intended` has the sense of the book, and `change` names the word that the book means.

Each other word that the dictionary does not have gets a note too, if the English translates it. For a borrowed word with a Lojban word in front, the note names both parts. For example, `mabrnmustela` has `mabru`, "mammal", and Mustela, the scientific name of the weasel. A word in quotation marks and the name of a person need no note.

Some gismu have a common second use of their places. For example, the dictionary gives `xruti` an agent, but many texts use it as "the first place goes back to the second place". Such a word has one fixed note about `place`, which is the same in each record. The word `xruti` is the only one. Each other word follows the rule for a misused place in the section `en`.

A `translation` note names a difference between the text and a known translation. `en` follows the text.

### `sense`

| Value | Meaning |
| --- | --- |
| `form` | The text shows the form of words, such as a name alone or a word in syllables. It has no `en`. |
| `random` | The order of the words has no sense. It has no `en`. |
| `foreign` | The text is in another language. It has no `en`. |

### Lines of a chat

In `chat.jsonl`, `source` names the log in [jbocirvei](https://github.com/int19h/jbocirvei) and the line of the text, as in "jbocirvei: irc/lojban/2003/2003-05-16.txt, line 12". If the exact line is not known, `source` names only the file. A few records have no place, and a few name another work that the text comes from.

A target, a note or a `change` can name a person of the chat and another line, such as "line 24". It is then a line of the same log. A target outside the text often repeats a few words of that line.

### `basis`

A record lists each basis that decided something. A record with `sense` has no `basis`.

| Value | Meaning |
| --- | --- |
| `words` | The words alone |
| `context` | The text around it in the chat, the message or the story |
| `book` | The translation or the explanation in *The Complete Lojban Language* |
| `collection` | The English of the muplis collection |
| `translation` | A translation by the author or by another person |
| `original` | The original of a translated work |
| `dictionary` | A definition in the dictionary for a rare word |

## What a record leaves out

A record has no place structure. A program such as jbotci can compute one at any time, and a list by hand only copies its output. If a place has a filler that a reader does not expect, a note about `place` says so. The same is true for the tree and for a formal term.

## Examples

A slip of the author changes the written meaning:

```json
{"cases": ["corpus.camxes.2182"], "text": " i lu ii since sei la tcacpi cu krica li'u ", "en": "\"(I am afraid:) a snake (the pigeon 'krica')!\"", "intended": {"en": "\"(I am afraid:) a snake (the pigeon cries)!\"", "text": "i lu ii since sei la tcacpi cu krixa li'u", "change": "The word krica is not in the dictionary. It is a slip for krixa, \"cry out\"."}, "basis": ["words"]}
```

A note gives the parts of a compound:

```json
{"about": "word", "note": "The dictionary does not have this compound. The English follows its parts.", "word": "xajyfi'e", "parts": ["xarju", "finpe"]}
```

The context gives the value of an open place, and a reference has a target in the text of another case:

```json
{"cases": ["corpus.camxes.2362"], "text": " i lu e'o go'i pe'u sei la alis cpesku li'u ", "en": "\"(Please:) [Someone: you] does so, please (Alice asks).\"", "refs": [{"word": "go'i", "at": [10, 14], "in": "corpus.camxes.2361", "to": [6, 25], "target": "ko te lisri fo mi'a"}], "basis": ["words", "context"]}
```

No rule fixes the target of `ra`, so the entry has `guess`:

```json
{"word": "ra", "at": [6, 8], "in": "corpus.camxes.2315", "to": [92, 102], "target": "lo'e matne", "guess": true}
```
