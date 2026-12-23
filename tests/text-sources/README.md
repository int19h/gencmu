# Text sources

This directory records where the literary texts and the short real texts of the corpus come from. `manifest.json` covers the longer works in `../corpus/literary.jsonl`. `excerpts.json` covers the short texts, and `../corpus/real-texts.jsonl` is their main file. This one manifest lists the `real.` cases of both corpus folders.

## Literary texts

The cases in `../corpus/literary.jsonl` cover texts from lojban.pw and suzypavlis.neocities.org. The collection includes eight short works, eleven song bodies, one journal entry, one story chapter, and one repaired sentence. The longest accepted body is Jordan DeLong's translation of The Book, at 6,022 characters. The cases follow the pipeline declarations and the caller configuration. The core sample includes 22 of these cases.

`manifest.json` records each source URL, download date, HTML snapshot, extracted text, and transformation. SHA-256 hashes identify the exact downloaded bytes and text inputs. Each variant lists its corpus case identifiers. The grammar commit records the version that produced the current expectations. The audit grammar commit records the parser version from the original survey.

The HTML files preserve the fetched pages without edits. The text files preserve the extracted source before typography cleanup or repairs.

### Extraction and boundaries

For lojban.pw, extraction selects one Lojban column and omits heading and metadata rows from short bodies. The Book uses the Jordan DeLong column. The Tlön sentence uses row 18 of the Lojban column. The manifest records the source rows for each extraction.

For suzypavlis, extraction selects the song body, the Lojban journal column, or one chapter of a story. It omits English translations, hover glosses, introductions, navigation, and footers. It retains small-font paragraph markers because the page displays them as text. The manifest records paragraph indices and the chapter heading where present.

The Great Winged Snake case covers chapter one only. Whole books are not inputs in this collection. The earlier audit tested Alice by chapter and Tlön by section, with smaller topic divisions within its longest section. No complete narrative chunk from those works passed `lojban/cll` or `lojban/bpfk`. This collection includes the Tlön quotation repair as a sentence with an original rejection twin.

### Typography and repairs

Original variants preserve the extracted body exactly. Typography variants replace decorative punctuation with spaces and preserve periods, commas, and phonemic apostrophes. They preserve Lojban quotation particles. They preserve foreign quotation bodies. Marked acute vowels become uppercase stress, grave vowels lose their accent, and digits become Lojban number words.

For suzypavlis, smart apostrophes between letters become straight apostrophes. Other smart single quotation marks become spaces.

Three changes beyond typography have separate variants and original rejection twins:

- Thlunrana replaces `bianfu` with `bi'anfu` for BPFK. This is a grammar adaptation, not a proven typo.
- Chapter one of The Great Winged Snake removes `.i` after `ni'o` at ten paragraph boundaries.
- The Tlön sentence restores three missing opening foreign quotation delimiters.

The corpus also records both outcomes for songs that pass `lojban/bpfk` and fail `lojban/cll`. A rejection records the first failure position, not a judgment about the author's dialect. The fixtures preserve the source wording apart from the listed transformations. No fixture silently replaces a dialect feature or a deliberate lyrical spelling.

### Maintenance

If a source changes, retain these snapshots until the replacement receives a separate review. If a grammar change alters an expectation, update the case with that grammar change. Keep the words, brackets, rejection stage, and failure position consistent with the corpus format in `../README.md`. The source manifest stores provenance outside the corpus schema. The cases do not use `seeded` or `reason`, because no other parser supplied their initial verdicts.

## Short real texts

The cases in `../corpus/real-texts.jsonl` are lines that speakers wrote for other speakers. Most of the texts hold a structure that few other cases have. The others show a convention of their author or a kind of source.

`excerpts.json` records each text's address, author, and date. The first part of an identifier names the kind of source:

| Kind | Source |
| --- | --- |
| `irc` | A channel log in the [jbocirvei](https://github.com/int19h/jbocirvei) archive |
| `mail` | A mailing list message in the same archive |
| `minutes` | A meeting transcript in the same archive |
| `discord` | A message in the [public archive](https://github.com/lojbo/roljboguhe-discord) of the roljbogu'e server. The archive has the license [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Each record gives the author, the address, and any changes. |
| `nalvai` | An example that the [nalvai](https://github.com/nalvai/nalvai.github.io) dictionary quotes from a chat or a work |
| `wiki` | A page of the Lojban wiki |
| `web` | A page of another site |

### Rules for a new text

These rules hold for both corpus folders. [Rules for the two folders](../README.md#rules-for-the-two-folders) says which folder a case belongs to. In each folder, the file for these cases is `real-texts.jsonl`.

Add one excerpt for each text to `excerpts.json`, and list all cases of the text there. The name of a case is `real.`, the `id` of the excerpt, and the last part of the pipeline name. An example is `real.irc.009.experimental`.

A parser result alone is no expectation. Read each text before you add a case, also if the text comes with a set from a collection:

- If the pipeline accepts the text, make sure that the brackets follow from the grammar and the written words. If the author left out a word and means another grouping, the case stays valid. State the difference in `meant`.
- If the pipeline rejects the text, make sure that the dialect or a slip of the author causes the failure. Also make sure that the stage and the position of the failure are right. A rejected case has no brackets.

Two limits hold for a text whose author means another grouping:

- If your own cut or your own change of characters causes the difference, do not add the text. It is not the text of the author.
- If the brackets show a possible fault of the grammar, do not add the text yet. It waits for a decision about the grammar.

`meant` has one or two short sentences. They state the grouping that the author means, and name the missing word if there is one. If the difference holds for some of the pipelines only, they name these pipelines. An example is the excerpt `irc.095`.

The case text keeps the author's words and spelling. Single spaces replace line breaks, and `changes` lists every other change. Do not correct an error of the author.

If the author corrects a text, take the last version that the source has in full. This can be an edit of the message or a new message with the whole text. If no pipeline accepts the last version, keep the version before it and say so in `note`. If the author corrects only one word in a later message, keep the text.

Give a text a case in each pipeline that accepts it. If a pipeline rejects a text because of its dialect or a slip of the author, the text can have a rejected case in that pipeline. This can be the only case of the text. Its `reason` names the dialect or the slip, so the case is in the main corpus.

Record the name that the author uses in the source. A log of a chat can name the writer only on the first line of a message. Record that name for the later lines too. If the source does not state an author, a translator or a title, do not record one. Do not record a mail address.

### Marks

`marks` lists the conventions that change how a text is read:

| Mark | Convention |
| --- | --- |
| `no-merger` | The author writes a name directly before its selbri, as in `la xag. troci`. The case turns `cbm` off in `lojban/experimental`. |
| `soi-pair` | The author writes `soi` with two sumti. The case turns `soi-clause` off in `lojban/experimental`. |
| `ce-ki-tau` | The author swaps cmavo, for example `tau` for `tu'a` and `ki` for `ke'a`. |
| `jboponei` | The author writes `po` for `lo su'u` and `nei` for `kei`. |
| `h-apostrophe` | The author writes `h` for the apostrophe. |
| `dot-below` | The author writes a dot below the glide of a diphthong, as in `poị`. |
| `jacu` | The author joins predicates with `je cu` in place of `gi'e`. |
| `ajbo` | The author starts a question with `.a` in place of `.i pau`. `lojban/experimental` reads this `.a` as a connective: a leading one at the start of a text, and a link between two predicates after a selbri. |
