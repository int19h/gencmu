# Where the corpus comes from

The corpus of gencmu holds texts by many people. Some are examples from books, some are chat and mail, and some are stories and poems. This document names the sources and thanks the authors.

The two folders of the corpus are [`corpus/`](corpus/) and [`corpus-extra/`](corpus-extra/). [The shared tests](README.md) explain them. Most of the texts are Lojban. The Eberban cases come from the Eberban project and from this project.

## Licenses

The MIT license of gencmu covers the code, the test expectations and the test sentences of this project. It does not cover the texts of other people. Their authors and translators keep their rights, and the terms of each source apply.

This document repeats the terms that a source states. If it gives no terms for a source, we found none. That does not mean that the text is free to use.

If a credit is wrong or missing, open an issue in [the gencmu repository](https://github.com/int19h/gencmu/issues).

## How to find the source of a case

Run this command from the repository root:

```
node tools/case-source.js corpus.camxes.2100
```

It prints the source, the author, the link, the terms and the changes. It also lists other cases with the same text.

The records are in [`text-sources/`](text-sources/README.md). `sources.json` maps each case to one source by the start of its id and by ranges of numbers. `excerpts.json`, `literary.json` and `borrowed.json` record single texts.

## Counts

The table counts the texts and the cases of each source. One text can have a case for each pipeline. A short work inside a collection counts with the collection. `node tools/case-source.js --write` writes this table and the table of published works.

| Source | Texts | Main cases | Extra cases | Share of all cases |
| --- | ---: | ---: | ---: | ---: |
| camxes list: "By-Hand test cases" | 351 | 115 | 257 | 0.9% |
| camxes list: "Red Book examples" | 1628 | 329 | 1311 | 3.9% |
| Alice's Adventures in Wonderland, in: Test sentences of the camxes parser | 813 | 328 | 510 | 2.0% |
| camxes list: chat of the #lojban channel, 2000 | 918 | 140 | 790 | 2.2% |
| camxes list: chat of the #lojban channel, 2002 | 9835 | 1623 | 8347 | 23.4% |
| camxes list: chat of the #lojban channel, 2003 | 8129 | 1372 | 6901 | 19.5% |
| camxes list: chat of the #lojban channel, 2004 | 835 | 191 | 660 | 2.0% |
| camxes list: sentences that camxes-py added | 4 | 1 | 3 | 0.0% |
| Alice's Adventures in Wonderland | 14 | 19 | 9 | 0.1% |
| muplis phrases | 1865 | 500 | 1423 | 4.5% |
| The Complete Lojban Language | 1667 | 1726 | 0 | 4.1% |
| Literary texts from lojban.pw and suzypavlis.neocities.org | 26 | 52 | 0 | 0.1% |
| Short real texts from chat, mail, wiki pages and web pages | 1798 | 2184 | 2707 | 11.5% |
| Real sentences in the tests of this project | 152 | 154 | 0 | 0.4% |
| Test corpus of the Eberban parser | 352 | 353 | 0 | 0.8% |
| Eberban tests of this project | 636 | 641 | 0 | 1.5% |
| Tests of the jbotci project | 362 | 454 | 0 | 1.1% |
| Lojban tests of this project | 6447 | 9420 | 0 | 22.2% |

## The sources

### The camxes list

Most cases come from one list of test sentences. Their ids start with `corpus.camxes.`, and the number is the number of the entry in the list, from zero.

1. [Robin Lee Powell](http://teddyb.org/~rlpowell/hobbies/lojban/grammar/) wrote camxes, the first PEG parser for Lojban, and collected the sentences in the file `test_sentences.txt`. The copy that we compared is from 2005. It states no license.
2. [camxes-py](https://github.com/lojban/camxes-py) by Riley Martinez-Lynch has the list since 2014. It numbered the sentences, removed repeated ones and added four. camxes-py has the MIT license. Its copyright line says "except where otherwise noted".
3. [jbotci](https://github.com/int19h/jbotci) uses the list of camxes-py since May 2026.
4. gencmu took the texts from jbotci in September 2026.

Some chat texts of the list are left out, because they concern private people or are not suitable. Of the other 22,513 texts, 28 are structural twins of their entries, and their ids end with `.twin`. Of the rest, 22,475 are equal to the entries in camxes-py. Eight texts lose the editorial note `(mu'ei)`, and two differ in a backslash.

The headings of Robin Lee Powell's file divide the list into these four parts:

- "By-Hand test cases" are sentences for single rules of the grammar.
- "Red Book examples" are the examples of *The Complete Lojban Language*.
- "Alice" is an earlier state of the translation of *Alice's Adventures in Wonderland* by la .xorxes.
- "IRC STUFF" is chat from the #lojban channel, from May 2000 to March 2004. [jbocirvei](https://github.com/int19h/jbocirvei) has the logs, and they name each speaker. A comparison by program found more than 99% of these entries in the logs. Most of the others are lines about an action of a speaker.

People also translated games, songs and stories in the chat. The table of published works lists the ones that we found.

The file [`meanings/chat.jsonl`](meanings/format.md) repeats many of the chat texts and says in English what each one means. The English, the corrected texts and the notes are ours. A few entries quote words from the lines around the text and name the person who wrote them.

### Alice's Adventures in Wonderland

The cases `corpus.alis.*` hold the whole book by Lewis Carroll in the Lojban of la .xorxes. The source is [alis.lojban.org](https://alis.lojban.org/), and the page states no license. The text came to gencmu through jbotci.

The text is divided into fourteen parts. It has small repairs in about fifty places, and jbotci made most of them. They restore a missing quotation mark, cmavo or space, or remove a `bo` or a stray word.

The file [`meanings/alice.jsonl`](meanings/format.md) repeats the Lojban text and says in English what each passage means. This English is our own rendering of the Lojban and not the text of Lewis Carroll. It also has corrected versions of some passages, and these changes are ours too.

### The muplis phrases

The cases `muplis.18.*` come from [the collection "muplis phrases"](https://lensisku.lojban.org/en/collections/18), which la gleki selected from [Tatoeba](https://tatoeba.org/). The number is the number of the item in the collection.

Tatoeba uses "the default Creative Commons Attribution 2.0 France license (CC-BY 2.0 FR)" for its sentences. [Its terms of use](https://tatoeba.org/en/terms_of_use) ask for the name of the author of each sentence. The collection does not give these names, so we credit the contributors of Tatoeba together.

The file [`meanings/muplis.jsonl`](meanings/format.md) repeats the phrases and says in English what each one means. Its readers also used the English sentences of the collection. Some English sentences are equal to those of the collection, and some notes quote a few words of it. The other sentences, the corrected phrases and the notes are ours.

### The Complete Lojban Language

The cases `cll.*` come from [*The Complete Lojban Language*](https://lojban.org/publications/cll/) by John Woldemar Cowan, published by The Logical Language Group in 1997. The id gives the number of the example. Many of these texts came to gencmu through jbotci. Some cases correct an error of the printed example, and their `reason` says so.

The section "Boring legalities" of the book has this notice:

> Copyright © 1997 by The Logical Language Group, Inc. All Rights Reserved.
>
> Permission is granted to make and distribute verbatim copies of this book, either in electronic or in printed form, provided the copyright notice and this permission notice are preserved on all copies.
>
> Permission is granted to copy and distribute modified versions of this book, provided that the modifications are clearly marked as such, and provided that the entire resulting derived work is distributed under the terms of a permission notice identical to this one.
>
> Permission is granted to copy and distribute translations of this book into another language, under the above conditions for modified versions, except that this permission notice may be stated in a translation that has been approved by the Logical Language Group, rather than in English.

The files `cll.jsonl` and `cll-1.0.jsonl` in [`meanings/`](meanings/format.md) adapt the examples and the English explanations of the book. They repeat the Lojban texts and say in English what each one means. The second file has the examples of the camxes list whose exact text no Lojban case `cll.*` has. Some of them also stand in CLL 1.1. Some English sentences are equal to the translation of the book, and some notes quote a few words of it. Some corrected sentences are the corrections that the book itself gives. The changes, the notes and the further corrections are ours.

The cases `cll.chrestomathy.*` come from five longer texts of the chrestomathy, an appendix of later editions. Three of the cases are structural twins, and their ids end with `.twin`. The authors and translators are in the table of published works.

### Literary texts

The cases `texts.*` come from two sites:

- [lojban.pw](https://lojban.pw/en/texts/) by Gleki Arxokuna, who is also la gleki, has translations of stories and poems.
- [suzypavlis.neocities.org](https://suzypavlis.neocities.org/lojban/) has the Lojban journal, stories and song translations of suzypavlis.

The file `literary.jsonl` has one sentence of the story *Tlön, Uqbar, Orbis Tertius*. It has only structural twins of the other works. Some other files quote short parts of the same works. A twin keeps the structure, the particles and the letter words of its source. Random letters replace each predicate word, each name and each foreign quotation, so a twin does not have the meaning of its source. The record of a twin names the work, its author, its translator and the page.

A twin does not hide everything. It keeps the order and the shapes of the words, so a person with the original work can guess some of them. That person then translates the work again. A quotation from the same place would show the words, so the corpus replaces it by a twin too.

[The license section of lojban.pw](https://lojban.pw/en/welcome/#license) says: "This work (Learn Lojban, by Gleki Arxokuna), identified by Gleki Arxokuna, is free of known copyright restrictions." This statement is about the textbook *Learn Lojban*. It does not name the stories on the site, which are works of other authors in translation. suzypavlis.neocities.org states no license.

### Short real texts

The cases `real.*` are short excerpts from chat, mail, meeting minutes, wiki pages and web pages. Each one has a record with its author, date and link. Many links go to [jbocirvei](https://github.com/int19h/jbocirvei), the public archive of Lojban texts. The Discord messages come from [the public archive of the roljbogu'e server](https://github.com/lojbo/roljboguhe-discord), which has the license [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Some excerpts are structural twins, and their ids have the part `.twin`. The corpus has a twin of the same work, and a quotation would show its words.

The file [`meanings/real.jsonl`](meanings/format.md) repeats these texts and says in English what each one means. The English, the corrected texts and the notes are ours. If the author or a translator gave an English version, some notes quote a few words of it. A few entries quote a line around the text to name what a word refers to.

Some tests of single rules also use real sentences. `borrowed.json` records these. For chat, it links to the oldest log that we found with the sentence, and the author is the name in the log.

### The Eberban corpus

Eberban is a language by mia. The cases `eberban.*` with the names of upstream files, such as `eberban.binds.*`, come from [the test corpus of the Eberban parser](https://github.com/eberban/eberban/tree/master/web/src/grammar/corpus). Many of the sentences are also in the Eberban reference grammar. Eberban has the MIT license, "Copyright (c) 2021 mia, johnjq, lagleki, ilmen, and other contributors."

The file [`meanings/eberban.jsonl`](meanings/eberban.jsonl) has 603 records for 607 accepted Eberban cases. It gives the written meaning in English and shows which referents fill the places of each predicate. See the [Eberban format](meanings/format-eberban.md).

### Tests of jbotci and gencmu

The other cases are test sentences that jbotci and gencmu wrote for single rules. Both projects have the MIT license. Some of these sentences repeat or change an example of another source.

## Published works

The table lists the works by other authors that the corpus quotes in part or in full. It also lists the works that the corpus replaces by structural twins. The last column gives the start of the case ids, with the numbers of the entries, or the name of the record file. It also marks the twins. If the translator is missing, the author wrote the text in Lojban, or the source names no translator.

| Work | Author | Translator into Lojban | Cases |
| --- | --- | --- | --- |
| [2026/8/31: coi coi](https://suzypavlis.neocities.org/lojban/karni/2026-08-31-coi-coi.html) | suzypavlis |  | `literary` (twin) |
| [A Charm invests a face](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2003/2003-07-08.txt#L11) | Emily Dickinson | sanxiyn | `corpus.camxes.` 19006 to 19013, 19015 (twin) |
| [A haiku in the chat](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2003/2003-06-02.txt#L108) | bancus |  | `corpus.camxes.` 16930 to 16931 (twin) |
| [A Princess of Mars](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2004/2004-03-20.txt#L3) | Edgar Rice Burroughs | bancus | `corpus.camxes.` 22564 |
| [A terrorist, he is watching](https://lojban.pw/en/texts/a-terrorist-he-is-watching/) | Wisława Szymborska | la uakci | `excerpts` |
| [Alice in Wonderland](https://lojban.pw/en/texts/alice-in-wonderland/) | Lewis Carroll | la .xorxes. | `excerpts` |
| [Alice in Wonderland](https://lojban.pw/en/texts/alice-in-wonderland/) | Lewis Carroll | la gleki | `excerpts` |
| [Alice's Adventures in Wonderland](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/grammars/camxes/support/test_sentences.txt) | Lewis Carroll | la .xorxes. | `corpus.camxes.` 1979 to 2791 |
| [Alice's Adventures in Wonderland](https://alis.lojban.org/) | Lewis Carroll | la .xorxes. | `corpus.alis.`, `borrowed` |
| [Alice's Adventures in Wonderland, chapter 1](https://github.com/int19h/cll/blob/main/chapters/a01.xml) | Lewis Carroll | la .xorxes. and others | `cll.chrestomathy.alice01` |
| [All Star](https://suzypavlis.neocities.org/lojban/zgike-valsi/tarzan.html) | Greg Camp | suzypavlis | `literary` (twin) |
| [Alone Again (Naturally)](https://suzypavlis.neocities.org/lojban/zgike-valsi/uenaisai.html) | Gilbert O'Sullivan | suzypavlis | `literary` (twin), `adhoc.syntax.elided-run.five-nested-abstractions.twin` (twin) |
| [Assessment of EGIDS Levels](https://nalvai.neocities.org/translations/egids-scale/) | M. Paul Lewis and Gary F. Simons | la nalvai | `excerpts` |
| [Bible, Daniel 12:4](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2003/2003-09-14.txt#L52) | not named | sanxiyn | `corpus.camxes.` 20315 to 20316 |
| [BPFK Section: Subordinators](https://mw.lojban.org/papri/BPFK_Section:_Subordinators) | not named |  | `excerpts` |
| [BPFK Section: Subordinators](https://mw.lojban.org/papri/BPFK_Section:_Subordinators) | Lewis Carroll | la .xorxes. | `excerpts` |
| [Carefree Wandering](https://www.youtube.com/watch?v=FGY3awgABhU) | Zhuangzi | geezmolycos | `excerpts` |
| [clani kerlo](https://docs.google.com/spreadsheets/d/1_vkiwqOIOIJPqZTiomzd4ApUSEQXhEY6CeyZD_6c-PA/edit?gid=1296186733#gid=1296186733) | la fagri |  | `excerpts` |
| [Colossal Cave Adventure](https://mw.lojban.org/papri/Colossal_Cave) | Will Crowther and Don Woods | Nick Nicholas, revised by Robin Lee Powell | `corpus.camxes.` 11900 to 11901, 11913 to 11976 |
| [dasri selmorji](https://suzypavlis.neocities.org/lojban/karni/2026-08-13-dasri.html) | suzypavlis |  | `excerpts` |
| [Doin' It Right](https://suzypavlis.neocities.org/lojban/zgike-valsi/dranicohe.html) | Thomas Bangalter, Guy-Manuel de Homem-Christo and Noah Lennox | suzypavlis | `literary` (twin) |
| [Emerald Tablet](https://lojban.pw/en/texts/emerald-tablet/) | not named | la gleki | `literary` (twin), `borrowed` (twin) |
| [Forest nymph](https://lojban.pw/en/texts/forest-nymph/) | Elin Pelin | la gleki | `cll.chrestomathy.forest-nymph.twin` (twin), `excerpts` (twin) |
| [gadri: an unofficial commentary from a logical point of view](https://mw.lojban.org/papri/gadri:_an_unofficial_commentary_from_a_logical_point_of_view) | guskant |  | `excerpts` |
| [Heigh-Ho](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2003/2003-10-25.txt#L22) | Larry Morey and Frank Churchill | rlpowell | `corpus.camxes.` 20854 |
| [How the enemy came to Thlunrana](https://lojban.pw/en/texts/how-the-enemy-came-to-thlunrana/) | Lord Dunsany | la gleki | `literary` (twin) |
| [In A Bitter Hour](https://lojban.pw/en/texts/in-a-bitter-hour/) | Kalman Kalocsay | la gleki and la nitcion | `excerpts` |
| [In a Grove](https://guskant.github.io/yabu/html5/jbopoho.html) | Ryūnosuke Akutagawa | la .guskant. | `excerpts` |
| [Invisible Touch](https://suzypavlis.neocities.org/lojban/zgike-valsi/klinasexance.html) | Tony Banks, Phil Collins and Mike Rutherford | suzypavlis | `literary` (twin) |
| [jetnu vrici](https://suzypavlis.neocities.org/lojban/karni/2026-06-22-jetnu-vrici.html) | suzypavlis |  | `excerpts` |
| [Jokes](https://lojban.pw/en/texts/jokes/) | not named | la gleki | `excerpts` |
| [Jump](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2003/2003-10-04.txt#L3) | Jermaine Dupri | norpan | `corpus.camxes.` 20674 |
| [Killing Me Softly With His Song](https://suzypavlis.neocities.org/lojban/zgike-valsi/catramilxe.html) | Charles Fox, Norman Gimbel and Lori Lieberman | suzypavlis | `literary` (twin) |
| [Krótkość żywota](https://cezram.neocities.org/jbo/) | Daniel Naborowski | la .ezras. | `borrowed` |
| [Kubla Khan](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/cll/editions/1.3.2/A1-chrestomathy.txt) | Samuel Taylor Coleridge |  | `cll.chrestomathy.in-xanadu` |
| [la “geizdas.”](https://suzypavlis.neocities.org/lojban/karni/2026-05-07-geizdas.html) | suzypavlis |  | `excerpts` |
| [la “jelca damba” ku (1/?)](https://suzypavlis.neocities.org/lojban/karni/2026-06-11-jelca-damba1.html) | suzypavlis |  | `excerpts` |
| [la “jelca damba” ku (2/?)](https://suzypavlis.neocities.org/lojban/karni/2026-06-28-jelca-damba2.html) | suzypavlis |  | `excerpts`, `borrowed` |
| [la “le ralcyda’a joi le po’o tunta” ku (1/4)](https://suzypavlis.neocities.org/lojban/karni/2026-09-10-ralcydaha1.html) | suzypavlis |  | `excerpts` |
| [la “le ralcyda’a joi le po’o tunta” ku (2/4)](https://suzypavlis.neocities.org/lojban/karni/2026-09-20-ralcydaha2.html) | suzypavlis |  | `excerpts` |
| [la “le ralcyda’a joi le po’o tunta” ku (3/4)](https://suzypavlis.neocities.org/lojban/karni/2026-09-24-ralcydaha3.html) | suzypavlis |  | `excerpts` |
| [la “le ralcyda’a joi le po’o tunta” ku (4/4)](https://suzypavlis.neocities.org/lojban/karni/2026-09-25-ralcydaha4.html) | suzypavlis |  | `excerpts` |
| [la “le snime salpo” ku](https://suzypavlis.neocities.org/lojban/karni/2026-05-05-salpo.html) | suzypavlis |  | `excerpts` |
| [la “le talsa balre” ku (1/2)](https://suzypavlis.neocities.org/lojban/karni/2026-05-10-balre1.html) | suzypavlis |  | `excerpts` |
| [la “le talsa balre” ku (2/2)](https://suzypavlis.neocities.org/lojban/karni/2026-05-11-balre2.html) | suzypavlis |  | `excerpts` |
| [la “le trene co tolmo’i” ku](https://suzypavlis.neocities.org/lojban/karni/2026-08-07-trene.html) | suzypavlis |  | `excerpts` |
| [la “vimli’u” ku](https://suzypavlis.neocities.org/lojban/karni/2026-05-29-vimlihu.html) | suzypavlis |  | `excerpts` |
| [la poi pelxu vau trajynobli](https://mw.lojban.org/papri/la_poi_pelxu_vau_trajynobli) | Michael Helsem |  | `excerpts`, `borrowed` |
| [la snime blabi](https://selpahi.de/snimeblabi.html) | Brothers Grimm | la selpa'i | `excerpts` |
| [le banli nalci bo since](https://suzypavlis.neocities.org/lojban/lisri/banli) | suzypavlis |  | `literary` (twin), `excerpts` (twin), `excerpts`, `borrowed`, `borrowed` (twin) |
| [le cmalu noltru](https://mw.lojban.org/papri/le_cmalu_noltru) | Antoine de Saint-Exupéry | la .xorxes. | `excerpts` |
| [le lisxra po’u la nensis.](https://suzypavlis.neocities.org/lojban/karni/2026-05-16-nensis.html) | suzypavlis |  | `excerpts` |
| [le mamta ku jukpa](https://suzypavlis.neocities.org/lojban/karni/2026-07-17-mamta-jukpa.html) | suzypavlis |  | `excerpts` |
| [le pagbu ke cfixu’a pinka be la nobli bandu tsapi](https://suzypavlis.neocities.org/lojban/karni/2026-07-13-nobli-bandu-tsapi.html) | suzypavlis |  | `excerpts`, `borrowed` |
| [letter song](https://www.youtube.com/watch?v=5r-JIZNGAMA) | doriko | tetsusquared | `borrowed` |
| [Litany Against Fear, from Dune](https://mw.lojban.org/papri/litany_Against_Fear) | Frank Herbert | Jordan DeLong | `corpus.camxes.` 6142 to 6146, 6231, 6271, 6315 to 6319 (twin) |
| [Little Things](https://mw.lojban.org/papri/little_Things) | Raymond Carver | Jordan DeLong | `excerpts` |
| [lo carvi ku joi lo tcati](https://suzypavlis.neocities.org/lojban/karni/2026-06-09-carvi-tcati.html) | suzypavlis |  | `excerpts` |
| [lo jbobau cu mo](https://www.youtube.com/watch?v=N-Y9eBBTrxU) | la solpa'i |  | `excerpts` |
| [lo selsku be la. godot.](https://selpahi.de/godot.html) | not named | la selpa'i | `excerpts` |
| [Lord's prayer](https://lojban.pw/en/texts/lords-prayer/) | not named | la gleki | `excerpts` |
| [Mad World](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/jbosnu/2019/2019-03-19.txt#L48) | Roland Orzabal | syski'os | `i216.audit.read-01567.twin` (twin) |
| [mi ckafi zvati](https://suzypavlis.neocities.org/lojban/karni/2026-07-29-ckafi-zvati.html) | suzypavlis |  | `excerpts` |
| [mi gunka tatpi](https://suzypavlis.neocities.org/lojban/karni/2026-05-12-gunka-tatpi.html) | suzypavlis |  | `excerpts` |
| [mi milxe viska le gugypaurkentyki sutyterjvi](https://suzypavlis.neocities.org/lojban/karni/2026-05-02-terjvi.html) | suzypavlis |  | `excerpts` |
| [mu’i ma mi cmecuxna zo “jimpe”](https://suzypavlis.neocities.org/lojban/karni/2026-09-25-jimpe.html) | suzypavlis |  | `excerpts` |
| [narcinse nunci’a](https://suzypavlis.neocities.org/lojban/karni/2026-05-22-narcinse.html) | suzypavlis |  | `excerpts` |
| [Navy Seal Copypasta](https://lojban.pw/en/texts/navy-seal-copypasta/) | not named | la pimlu | `excerpts` |
| [Navy Seal Copypasta](https://lojban.pw/en/texts/navy-seal-copypasta/) | not named | la gleki | `excerpts` |
| [Nomic: the initial set of rules](https://mw.lojban.org/papri/nomicRules) | Peter Suber | LaNorpan | `corpus.camxes.` 14649 to 14650, 16036 to 16037 |
| [Official Lojban](https://docs.google.com/spreadsheets/d/1_vkiwqOIOIJPqZTiomzd4ApUSEQXhEY6CeyZD_6c-PA/edit?gid=1862526252#gid=1862526252) | la uakci |  | `excerpts`, `borrowed` |
| [Once You Had Gold](https://suzypavlis.neocities.org/lojban/zgike-valsi/puzukusolji.html) | Enya, Roma Ryan and Nicky Ryan | suzypavlis | `literary` (twin) |
| [pa kusru verba](https://suzypavlis.neocities.org/lojban/karni/2026-07-24-kusru-verba.html) | suzypavlis |  | `excerpts` |
| [pe’a la cevni ku nenri le tcila](https://suzypavlis.neocities.org/lojban/karni/2026-06-03-cevni-tcila.html) | suzypavlis |  | `excerpts` |
| [pe’a mi gasta je lindi](https://suzypavlis.neocities.org/lojban/karni/2026-05-19-gasta-lindi.html) | suzypavlis |  | `excerpts` |
| [People Make the World Go Round](https://suzypavlis.neocities.org/lojban/zgike-valsi/prenucuntu.html) | Thom Bell and Linda Creed | suzypavlis | `literary` (twin) |
| [Popular Mechanics](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2002/2002-05-12--2002-11-28.txt#L779) | Raymond Carver | fracture | `corpus.camxes.` 4263 |
| [prami simbi'o](https://www.youtube.com/watch?v=g3BQ-pE7ypY) | Djemynai |  | `borrowed` |
| [Promises, Promises](https://suzypavlis.neocities.org/lojban/zgike-valsi/nupre.html) | Burt Bacharach and Hal David | suzypavlis | `literary` (twin) |
| [Proud Mary](https://suzypavlis.neocities.org/lojban/zgike-valsi/lameris.html) | John Fogerty | suzypavlis | `literary` (twin) |
| [Pump Up the Jam](https://suzypavlis.neocities.org/lojban/zgike-valsi/kolaurgau.html) | Manuela Kamosi and Jo Bogaert | suzypavlis | `literary` (twin) |
| [ralci nu zalvi](https://suzypavlis.neocities.org/lojban/karni/2026-09-03-zalvi.html) | suzypavlis |  | `excerpts` |
| [Row, Row, Row Your Boat](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2003/2003-10-02.txt#L11) | not named | bancus | `corpus.camxes.` 20631 |
| [Sonnet 73](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2003/2003-10-20.txt#L5) | William Shakespeare | sanxiyn | `corpus.camxes.` 20834 |
| [Terry the Tiger Visits the Big City](https://lojban.pw/en/texts/terry-the-tiger-visits-the-big-city/) | Michael Turniansky |  | `cll.chrestomathy.terry.twin` (twin), `literary` (twin) |
| [The black-n-blue night, and The Red Moon](https://lojban.pw/en/texts/various-texts/) | Joanna Kurki (The Red Moon) |  | `literary` (twin) |
| [The Book](https://lojban.pw/en/texts/the-book/) | H. P. Lovecraft | Jordan DeLong | `literary` (twin) |
| [The Book](https://lojban.pw/en/texts/the-book/) | H. P. Lovecraft | Michael Helsem | `excerpts` (twin), `excerpts` |
| [The Book](https://lojban.pw/en/texts/the-book/) | H. P. Lovecraft | la gleki | `excerpts` (twin), `borrowed` (twin) |
| [The Clockmaker](https://mw.lojban.org/papri/le_junla_zbasu) | Robert Louis Stevenson | la .xorxes. | `excerpts` |
| [The Egg](https://nalvai.neocities.org/translations/the-egg/) | Andy Weir | la nalvai | `excerpts` |
| [The Girl from Ipanema](https://lojban.pw/en/texts/the-girl-from-ipanema/) | Antônio Carlos Jobim and Vinicius de Moraes | la gleki | `literary` (twin) |
| [The Library of Babel](https://mw.lojban.org/papri/la_ckuzda_pe_la_babel) | Jorge Luis Borges | la .xorxes. | `excerpts` |
| [The Mask](https://lojban.pw/en/texts/the-mask/) | Stanisław Lem | la gleki | `excerpts`, `borrowed` |
| [The Metamorphosis](https://mw.lojban.org/images/f/fc/lonubinxo.pdf) | Franz Kafka | la .xorxes. | `excerpts` |
| [The Naming of Cats](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2003/2003-05-27.txt#L49) | T. S. Eliot | sanxiyn | `corpus.camxes.` 16574 |
| [The North Wind and the Sun](https://lojban.pw/en/texts/the-north-wind-and-the-sun/) | Aesop | an anonymous translator, revised by la gleki | `cll.chrestomathy.north-wind.twin` (twin), `literary` (twin) |
| [The Princess Bride](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2002/2002-11-29--2002-12-26.txt#L167) | William Goldman | bancus | `corpus.camxes.` 12654 |
| [The Restaurant of Many Orders](https://docs.google.com/document/d/10Rnm80SieLrpFnk9kn_9bCuon96CNSPTA8hqVaWQYbQ/edit?tab=t.0) | Kenji Miyazawa | la .tijlan. | `excerpts` |
| [The Satanic Bible](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2003/2003-04-16.txt#L47) | Anton LaVey | bancus | `corpus.camxes.` 15583 |
| [The Scientific Ape](https://mw.lojban.org/papri/le_saske_smani) | Robert Louis Stevenson | la .xorxes. | `excerpts` |
| [The Song That Never Ends](https://mw.lojban.org/papri/the_Song_That_Never_Ends) | Norman Martin | zirbolc and others | `corpus.camxes.` 8864 to 8868 (twin) |
| [The Windmills of Your Mind](https://suzypavlis.neocities.org/lojban/zgike-valsi/lebifmlo.html) | Michel Legrand, Alan Bergman and Marilyn Bergman | suzypavlis | `literary` (twin) |
| [The Wonderful Wizard of Oz](https://selpahi.de/oz_plain.html) | L. Frank Baum | la selpa'i | `excerpts` |
| [There Will Come Soft Rains](https://lojban.pw/en/texts/there-will-come-soft-rains/) | Sara Teasdale | la lalxu | `literary` (twin) |
| [Tlön, Uqbar, Orbis Tertius](https://lojban.pw/en/texts/tlon-uqbar/) | Jorge Luis Borges | la gleki | `literary`, `excerpts` |
| [To Kill a Child](https://lojban.pw/en/texts/to-kill-a-child/) | Stig Dagerman | la danmo rozgu | `excerpts` (twin) |
| [To Kill a Child](https://lojban.pw/en/texts/to-kill-a-child/) | Stig Dagerman | danmo rozgu, revised by la gleki | `i216.audit.read-01606.twin` (twin), `i216.audit.read-02933.twin` (twin), `i216.audit.read-04286.twin` (twin) |
| [Universal Declaration of Human Rights](https://github.com/int19h/jbocirvei/blob/8c1579254e73c72d20d202557e42d4d92346f6bc/irc/lojban/2002/2002-11-29--2002-12-26.txt#L965) | United Nations | tirno | `corpus.camxes.` 13176 to 13177 |
| [voksa](https://suzypavlis.neocities.org/lojban/karni/2026-07-06-voksa.html) | suzypavlis |  | `excerpts` |
| [zi’o lafti](https://suzypavlis.neocities.org/lojban/prux/ziholafti) | Joi Massat |  | `borrowed` (twin) |

## Thanks

We thank everyone who wrote, translated and collected these texts. The speakers of the #lojban channel, the members of the Lojban mailing lists and the contributors of Tatoeba wrote most of the sentences. Robin Lee Powell, Riley Martinez-Lynch and la gleki collected them. The corpus shows how people use Lojban because they shared their texts.
