# Sentences and predicates

The root owns leading layout. A paragraph head takes its annotations before its first sentence starts.

```jbogenbau
%rule text
  *entry-layout *top-text ⊣
%rule entry-layout
  [leading-gap]
%conditions
  ¬$.following-tokens.parse((raw-gap-token | hesitation) …)
%rule po-head
  po-head-core [{free-suffix}]
%conditions
  ¬$.following-tokens.parse(free-suffix …).error-free,
  ¬$.following-tokens.parse([DU] clean-da …).error-free
%rule po-head-core
  PO
%rule starter-head
  [{free-prefix}] (A | O | NI)
```

A definition takes a root, compound, freeform or gi variable. BE ends an argument list. Without BE the same words can enter the chain.

```jbogenbau
%rule a-sentence-by(@Policy)
  | [+A [{free-suffix-by(@Policy)}]] inner-predicate-by(@Policy)
  | {free-prefix} A [{free-suffix-by(@Policy)}] inner-predicate-by(@Policy)
%diagnose fault-a-sentence
%rule a-sentence = a-sentence-by("strict")

%rule o-sentence-by(@Policy)
  [{free-prefix}] O [{free-suffix-by(@Policy)}] definable inner-predicate-by(@Policy)
%diagnose fault-o-sentence
%rule o-sentence = o-sentence-by("strict")

%rule ni-sentence
  [{free-prefix}] NI definable
%diagnose fault-ni-sentence

%rule definable
  $d:definable-usage
%conditions
  ¬$d.onward.parse(prefixed-mi …)

%rule definable-usage
  [{namespace-step}] definable-part

%rule namespace-step
  (definable-part | prefixed-mi) PI

%rule definable-part
  [{free-prefix}] (GI | Freeform | Whole<Compound> | Root)

%rule prefixed-mi
  [{free-prefix}] MI

%rule inner-predicate-by(@Policy)
  [arguments-list] chain-by(@Policy)
%diagnose fault-inner-predicate
%rule inner-predicate = inner-predicate-by("strict")

%rule arguments-list
  [{KI | GI | prefixed-ba}] BE
```

A chain compares each finished repeat with its target. The mask keeps quoted content and drops outer annotations and trailing damage layout.

```jbogenbau
%const $ASIDES #(·free-prefix ∪ ·free-suffix-by ∪ ·erased-chain)
%const $PA-OMISSIONS #(·damage-separator ∪ ($ASIDES ∖ (·quoted-text↘⋮$ASIDES)))

%rule chain-by(@Policy)
  [{erased-chain}] chain-inner-by(@Policy)
%diagnose fault-chain
%rule chain = chain-by("strict")

%rule erased-chain
  restart-chain [{free-prefix-by(silent-unit(DU), ri-metadata)}] RI

%rule restart-chain
  chain-inner
%conditions
  $ ≇ #(⋱ chain-inner⁅ annotated-bi chain ⁆)
%silent

%rule chain-inner-by(@Policy)
  | annotated-bi-by(@Policy) chain-by(@Policy)
  | step-by(@Policy)
%diagnose fault-chain-inner
%rule chain-inner = chain-inner-by("strict")

%rule step-by(@Policy)
  | [prefixed-si] annotated-verb-by(@Policy) step-tail-by(@Policy)
  | resumed-step-by(@Policy)
%rule step = step-by("strict")

%rule resumed-step-by(@Policy)
  [prefixed-si] $v:annotated-verb-by(@Policy) step-tail-by(@Policy)
    {resume-head $e:annotated-verb-by(@Policy) step-tail-by(@Policy)}
%conditions
  @Policy = "form" ∨ $e.all($x ↦ ($x ∖ $PA-OMISSIONS) ≅ ($v ∖ $PA-OMISSIONS))
%rule resumed-step = resumed-step-by("strict")

%rule step-tail-by(@Policy)
  [{bind-group-by(@Policy)}] [chain-inner-by(@Policy)]
%rule step-tail = step-tail-by("strict")

%rule resume-head
  owned-pa [prefixed-si]
%diagnose fault-resume-head

%rule annotated-bi-by(@Policy)
  [{free-prefix}] BI [{free-suffix-by(@Policy)}]
%rule annotated-bi = annotated-bi-by("strict")

%rule prefixed-si
  [{free-prefix}] SI
%diagnose fault-prefixed-si

%rule verb-by(@Policy)
  [{prefixed-zi [prefixed-si]}] base-verb-by(@Policy)
%rule verb = verb-by("strict")

%rule annotated-verb-by(@Policy)
  verb-by(@Policy) [{free-suffix-by(@Policy)}]
%rule annotated-verb = annotated-verb-by("strict")

%rule prefixed-zi
  [{free-prefix}] ZI
%diagnose fault-prefixed-zi
```

VI opens a bind and FI introduces another member. The written closer has the same leaf on every route.

```jbogenbau
%rule bind-group-by(@Policy)
  bind-first-by(@Policy) [{bind-next-by(@Policy)}] *bind-end
%rule bind-group = bind-group-by("strict")

%rule bind-first-by(@Policy)
  [{annotated-bi-by(@Policy)}] annotated-vi-by(@Policy) inner-predicate-by(@Policy)
%diagnose fault-bind-first
%rule bind-first = bind-first-by("strict")

%rule bind-next-by(@Policy)
  [{annotated-bi-by(@Policy)}] annotated-fi-by(@Policy) inner-predicate-by(@Policy)
%diagnose fault-bind-next
%rule bind-next = bind-next-by("strict")

%rule annotated-vi-by(@Policy)
  [{free-prefix}] VI [{free-suffix-by(@Policy)}]
%rule annotated-vi = annotated-vi-by("strict")

%rule annotated-fi-by(@Policy)
  owned-fi [{free-suffix-by(@Policy)}]
%rule annotated-fi = annotated-fi-by("strict")

%rule bind-end
  | owned-vei
  | [+VEI<_Elided>]

%rule owned-vei
  VEI

%rule owned-fi
  [{free-prefix}] FI

%rule owned-pa
  PA
```

Each verb requests its own word family. A word quote requests one operand. An opener inside that operand stays a particle.

```jbogenbau
%rule base-verb-by(@Policy)
  | definable-usage
  | inline-assignment
  | KI
  | prefixed-ba
  | prefixed-mi
  | grammatical-quote
  | word-quote
  | spelling-quote
  | foreign-quote
  | enumeration-by(@Policy)
  | borrowing-group
  | number
%diagnose fault-base-verb
%rule base-verb = base-verb-by("strict")

%rule inline-assignment
  [{free-prefix}] BO (KI | bo-variable)

%rule bo-variable
  [definable PI] [{free-prefix}] GI

%rule prefixed-ba
  [{free-prefix}] BA
%rule word-quote
  [{free-prefix}] clean-ci ci-operand
%rule ci-operand
  | Operand<Particle>
  | Operand<Root>
  | Whole<Compound>
  | Operand<Borrowing>
%rule spelling-quote
  [{free-prefix}] Spelling<Quote>
%rule foreign-quote
  [{free-prefix}] (Foreign<Quote> | COI)
```

An enumeration uses either leading separators or separators between items. A number and a borrowing keep their own termination tests.

```jbogenbau
%rule enumeration-by(@Policy)
  [{free-prefix}] PE [{free-suffix-by(@Policy)}]
    (prefix-form-by(@Policy) | separator-form-by(@Policy)) *enum-end
%diagnose fault-enumeration
%rule enumeration = enumeration-by("strict")

%rule prefix-form-by(@Policy)
  prefixed-bu [{[{annotated-bi-by(@Policy)}] enumerated-verb-by(@Policy)}]
%rule prefix-form = prefix-form-by("strict")

%rule enumerated-verb-by(@Policy)
  [prefixed-si] annotated-verb-by(@Policy) [{bind-group-by(@Policy)}]
%rule enumerated-verb = enumerated-verb-by("strict")

%rule separator-form-by(@Policy)
  [arguments-list] {chain-by(@Policy) / prefixed-bu}
%diagnose fault-separator-form
%rule separator-form = separator-form-by("strict")

%rule prefixed-bu
  owned-bu

%rule owned-bu
  [{free-prefix}] BU

%rule enum-end
  | owned-pei
  | [+PEI<_Elided>]

%rule owned-pei
  PEI

%rule borrowing-group
  {Borrowing} [$b:+BE]
%conditions
  $b ∨ ¬$.following-tokens.parse(Borrowing …)

%rule number
  [TI JU] number-body [$j:+JI]
%conditions
  $j ∨ ¬$.following-tokens.parse(number-continuation …)
%diagnose fault-number

%rule number-continuation
  TI | JU | JO | JA | JE

%rule number-body
  | digits [JE digits]
  | digits JO [digits] [JA digits] [JE digits]
  | JO digits [JA digits] [JE digits]
  | JO JA digits [JE digits]
  | JO JE digits
  | JE digits

%rule digits
  {TI}
```

A prefix attaches metadata. A suffix can attach an interjection or a note. Each pending metadata word before RI warns on its own occurrence.

```jbogenbau
%rule free-prefix-by(@Scope, @Metadata)
  [@Scope] @Metadata
%rule free-prefix = free-prefix-by(DU, DI)
%rule silent-unit(@Unit)
  @Unit
%silent
%rule ri-metadata
  *silent-unit(DI)
%warning "metadata before ri has no target"
%rule free-suffix-by(@Policy)
  [DU] (interjection-by(@Policy) | parenthetical)
%rule free-suffix = free-suffix-by("strict")
%rule interjection-by(@Policy)
  DE [prefixed-si] verb-by(@Policy)
%rule interjection = interjection-by("strict")
```

Each marker reads its selected word. Its actual family and word boundary apply inside a note or quote.

```jbogenbau
%rule clean-da
  DA

%rule clean-dai
  DAI

%rule clean-ci
  CI

%rule clean-ca
  CA

%rule clean-cai
  CAI

%rule prefixed-cai
  [{free-prefix}] *clean-cai
%rule owned-dai
  *clean-dai
%rule non-pa-cai-head
  | owned-fi
  | owned-vei
  | owned-pei
  | owned-bu
  | owned-dai
%rule cai-head
  | *non-pa-cai-head
  | owned-pa
%rule ordinary-head
  | starter-head
  | po-head-core
  | prefixed-cai
  | cai-head
%rule physical-end
  ⊣
%rule separated-cai
  *recovery-pause *clean-cai
%rule separated-dai
  *recovery-pause owned-dai
%rule omitted-final-cai
  [+CAI<_Elided>] ⊣
%rule omitted-cai
  [+CAI<_Elided>]
%conditions
  $.following-tokens.parse(cai-head …).error-free ∨ $.following-tokens.parse(⊣)
```

A quote can close with CAI or release a head after it reads material. A note needs material and its own written DAI.

```jbogenbau
%rule grammatical-quote
  | [{free-prefix}] clean-ca quoted-text<Written> *prefixed-cai
  | [{free-prefix}] clean-ca $q:quoted-text<Omitted> *omitted-cai
  | [{free-prefix}] clean-ca $m:quoted-text<Omitted> *multi-sentence-cai-elided
  | [{free-prefix}] clean-ca quoted-text<DamageWritten> *separated-cai
  | [{free-prefix}] clean-ca quoted-text<DamageFinal> *omitted-final-cai
%conditions
  $q ≇ $SEVERAL-SENTENCES ∨ $.following-tokens.parse(⊣),
  $m ≅ $SEVERAL-SENTENCES

%const $SEVERAL-SENTENCES
  #·quoted-text⁅ ⋯ paragraph paragraph ⋯ ⁆ ∪
  #·quoted-text⁅ ⋯ paragraph⁅ ⋯ sentence ⋯ sentence ⋯ ⁆ ⋯ ⁆

%rule multi-sentence-cai-elided
  *omitted-cai
%conditions
  ¬$.following-tokens.parse(⊣)
%warning "a quote of several sentences omits cai before more text"

%rule quoted-text
  | *normal-quote → {Written}
  | *guarded-nonempty-quote → {Omitted}
  | *quote-list("written") → {DamageWritten}
  | *quote-list("end") → {DamageFinal}

%rule parenthetical
  | clean-da *nonempty-normal-note owned-dai
  | clean-da *note-list("written") *separated-dai
%diagnose fault-parenthetical

%rule top-text = text-list("root", physical-end, spaced-ra, "strict", "normal")
%rule quote-list(@Mode)
  *text-list("quote", quote-return, quote-exit, "form", @Mode)
%rule normal-quote = quote-list("normal")
%rule guarded-nonempty-quote = quote-list("omitted")
%rule note-list(@Mode)
  *text-list("note", owned-dai, note-exit, "strict", @Mode)
%rule nonempty-normal-note = note-list("normal")

%rule quote-return
  | prefixed-cai
  | cai-head
  | physical-end
%rule quote-exit
  | spaced-ra
  | separated-cai
%rule note-exit
  | spaced-ra
  | separated-dai
```

Flags belong to the text. Each written PO requires a sentence slot and keeps its suffixes. A written starter opens each later sentence.

```jbogenbau
%rule text-list(@K, @R, @X, @P, @M)
  | {DO} *after-flags(@K, @R, @X, @P, @M, "yes")
  | *after-flags(@K, @R, @X, @P, @M, "no")
%rule after-flags(@K, @R, @X, @P, @M, @Prior)
  | *paragraphs(@K, @R, @X, @P, @M, @Prior)
  | *empty-finish(@K, @M, @Prior)
%conditions
  ¬$.onward.parse(DO …)
%rule empty-finish(@K, @M, @Prior)
  ε
%conditions
  @M = "normal" ∧ (@K ≠ "note" ∨ @Prior = "yes")
    ∨ @M = "omitted" ∧ @Prior = "yes"
%rule paragraphs(@K, @R, @X, @P, @M, @Prior)
  | *paragraph-for(@K, @R, @X, @P, @M, @Prior)
  | *paragraph-for(@K, @R, @X, @P, "before-po", @Prior)
    *marked-paragraphs(@K, @R, @X, @P, @M)
%rule marked-paragraphs(@K, @R, @X, @P, @M)
  *paragraphs(@K, @R, @X, @P, @M, "yes")
%conditions
  $.onward.parse(po-head-core …)
%rule paragraph-for(@K, @R, @X, @P, @M, @Prior)
  $p:paragraph
%conditions
  $p'kind = @K,
  $p'finish = @M,
  $p'prior = @Prior
%rule paragraph
  | *paragraph-body("root", physical-end, spaced-ra, "strict", "normal", "yes")
      → {kind: "root", finish: "normal", prior: "yes"}
  | *paragraph-body("root", physical-end, spaced-ra, "strict", "normal", "no")
      → {kind: "root", finish: "normal", prior: "no"}
  | *paragraph-body("root", physical-end, spaced-ra, "strict", "before-po", "yes")
      → {kind: "root", finish: "before-po", prior: "yes"}
  | *paragraph-body("root", physical-end, spaced-ra, "strict", "before-po", "no")
      → {kind: "root", finish: "before-po", prior: "no"}
  | *paragraph-body("note", owned-dai, note-exit, "strict", "normal", "yes")
      → {kind: "note", finish: "normal", prior: "yes"}
  | *paragraph-body("note", owned-dai, note-exit, "strict", "normal", "no")
      → {kind: "note", finish: "normal", prior: "no"}
  | *paragraph-body("note", owned-dai, note-exit, "strict", "written", "yes")
      → {kind: "note", finish: "written", prior: "yes"}
  | *paragraph-body("note", owned-dai, note-exit, "strict", "written", "no")
      → {kind: "note", finish: "written", prior: "no"}
  | *paragraph-body("note", owned-dai, note-exit, "strict", "before-po", "yes")
      → {kind: "note", finish: "before-po", prior: "yes"}
  | *paragraph-body("note", owned-dai, note-exit, "strict", "before-po", "no")
      → {kind: "note", finish: "before-po", prior: "no"}
  | *paragraph-body("quote", quote-return, quote-exit, "form", "normal", "yes")
      → {kind: "quote", finish: "normal", prior: "yes"}
  | *paragraph-body("quote", quote-return, quote-exit, "form", "normal", "no")
      → {kind: "quote", finish: "normal", prior: "no"}
  | *paragraph-body("quote", quote-return, quote-exit, "form", "written", "yes")
      → {kind: "quote", finish: "written", prior: "yes"}
  | *paragraph-body("quote", quote-return, quote-exit, "form", "written", "no")
      → {kind: "quote", finish: "written", prior: "no"}
  | *paragraph-body("quote", quote-return, quote-exit, "form", "end", "yes")
      → {kind: "quote", finish: "end", prior: "yes"}
  | *paragraph-body("quote", quote-return, quote-exit, "form", "end", "no")
      → {kind: "quote", finish: "end", prior: "no"}
  | *paragraph-body("quote", quote-return, quote-exit, "form", "omitted", "yes")
      → {kind: "quote", finish: "omitted", prior: "yes"}
  | *paragraph-body("quote", quote-return, quote-exit, "form", "omitted", "no")
      → {kind: "quote", finish: "omitted", prior: "no"}
  | *paragraph-body("quote", quote-return, quote-exit, "form", "before-po", "yes")
      → {kind: "quote", finish: "before-po", prior: "yes"}
  | *paragraph-body("quote", quote-return, quote-exit, "form", "before-po", "no")
      → {kind: "quote", finish: "before-po", prior: "no"}
%rule paragraph-body(@K, @R, @X, @P, @M, @Prior)
  | po-head *sentence-list(@K, @R, @X, @P, @M, @Prior, "required")
  | *unmarked-slots(@K, @R, @X, @P, @M, @Prior)
%rule unmarked-slots(@K, @R, @X, @P, @M, @Prior)
  *sentence-list(@K, @R, @X, @P, @M, @Prior, "first")
%conditions
  ¬$.onward.parse(po-head-core …)
%rule sentence-list(@K, @R, @X, @P, @M, @Prior, @At)
  | *at-slot(@K, @R, @X, @P, @M, @Prior, @At)
  | *at-slot(@K, @R, @X, @P, "before-starter", @Prior, @At)
    *next-written-slot(@K, @R, @X, @P, @M)
%rule next-written-slot(@K, @R, @X, @P, @M)
  *sentence-list(@K, @R, @X, @P, @M, "yes", "later")
%conditions
  $.onward.parse(starter-head …).error-free

%rule initial-body-by(@Policy)
  sentence-by(@Policy)
%diagnose fault-body
%rule sentence-by(@Policy)
  | a-sentence-by(@Policy)
  | o-sentence-by(@Policy)
  | ni-sentence
%rule sentence = sentence-by("strict")
%rule initial-body = initial-body-by("strict")
%rule explicit-body-by(@Policy)
  *initial-body-by(@Policy)
%conditions
  $.onward.parse(starter-head …).error-free
%rule explicit-body = explicit-body-by("strict")
%rule at-slot(@K, @R, @X, @P, @M, @Prior, @At)
  *slot(initial-body, *initial-body, initial-body-by(@P), @K, @R, @X, @P, @M, @Prior, @At)
%conditions
  @At ≠ "later"
%extend-rule at-slot(@K, @R, @X, @P, @M, @Prior, @At)
  *slot(explicit-body, *explicit-body, explicit-body-by(@P), @K, @R, @X, @P, @M, @Prior, @At)
%conditions
  @At = "later"
```

Every erasure ends at its own RA. A restart can read a written sentence or return to its paragraph or enclosing text.

```jbogenbau
%rule slot(@O, @Read, @D, @K, @R, @X, @P, @M, @Prior, @At)
  | *ordinary-finish(@O, @Read, @M)
  | erasure(@O, @Read, @D, @K, @X, @Prior) *restart(@K, @R, @X, @P, @M)
  | *damage-finish(@O, @D, @K, @X, @M, @Prior, @At)
%rule ordinary-finish(@O, @Read, @M)
  @Read
%conditions
  @M = "normal"
    ∨ @M = "before-po" ∧ $.following-tokens.parse(po-head-core …)
    ∨ @M = "before-starter" ∧ $.following-tokens.parse(starter-head …).error-free
%extend-rule ordinary-finish(@O, @Read, @M)
  *healthy-last(@Read, @O)
%conditions
  @M = "omitted"
%rule restart(@K, @R, @X, @P, @M)
  *slot(restart-body-by(@R, "strict"), *restart-body-by(@R, "strict"), restart-body-by(@R, @P),
    @K, @R, @X, @P, @M, "yes", "restart")
%diagnose erasure-needs-starter
%rule restart-body-by(@R, @Policy)
  | *explicit-body-by(@Policy)
  | *at-next-po
  | *at-return(@R)
%rule at-next-po
  ε
%conditions
  $.following-tokens.parse(po-head-core …)
%rule at-return(@R)
  ε
%conditions
  $.following-tokens.parse(@R …)
%rule healthy-last(@Read, @O)
  @Read
%conditions
  ¬$.following-tokens.parse(non-pa-cai-head …).error-free.any($h ↦
    $.onward.parse(inside-head(@O) …).any($r ↦ $r.span.last-token = $h.span.last-token))
%rule inside-head(@O)
  [{_}] $h:non-pa-cai-head
%conditions
  $.live-prefix(@O, $h)
```

A raw slot tests each earlier cut for progress or a return. A complete strict sentence keeps its structure when RA erases it.

```jbogenbau
%rule erasure(@O, @Read, @D, @K, @X, @Prior)
  *raw-slot(@O, @D, @K, @X, @Prior, *erase-body(@O, @Read), eraser-end, *eraser-end, "erase")
%rule erase-body(@O, @Read)
  | $s:*completed-erased(@Read)
  | $r:erased-letters
%conditions
  $s.parse(completed-erased(@Read)).error-free,
  ¬$r.parse(completed-erased(@Read)).error-free
%silent
%rule completed-erased(@Read)
  @Read
%conditions
  $.tokens.present
%rule eraser-end
  spaced-ra
%rule erased-letters
  [{_}]
```

At physical end, a quote can keep a failed sentence unless its strict slot still waits for an entered foreign payload to close. The last condition follows ordinary entries through unfinished children. It excludes entries from probes, raw alternatives and diagnostic trials. At a written closer or RA inside the payload, the strict proof stays live through the marker. An open spelling body or note alone leaves no wait for `foreign-close`.

```jbogenbau
%rule raw-slot(@O, @D, @K, @X, @Prior, @ReadBody, @Exit, @ReadExit, @Action)
  $w:@ReadBody $e:@ReadExit
%conditions
  ¬($w.parse(past-progress(@O, @D, @K, @Prior) …)
    ∨ (@Action = "written" ∧ $.parse(@D @Exit).error-free)
    ∨ (@Action = "end" ∧ $w.parse(@D).error-free)),
  ¬$w.parse(missed-exit(@O, @X) …),
  @Action = "end" ∨ ¬$.live-prefix(@O, $e),
  @Action ≠ "end" ∨ ¬$w.waiting-for(@O, foreign-close)
%rule past-progress(@O, @D, @K, @Prior)
  | outlived(@O, @D)
  | passed-end(@O, @D)
  | released-quote(@O, @D, @K, @Prior)
%rule outlived(@O, @D)
  [{_}] $u:_
%conditions
  $.live-prefix(@D, $u),
  ¬$.live-prefix(@O, $u)
%rule missed-exit(@O, @X)
  [{_}] $e:@X
%conditions
  ¬$.live-prefix(@O, $e)
%rule passed-end(@O, @D)
  $done:@D $h:ordinary-head
%conditions
  $done.caller-takes($h),
  ¬$.live-prefix(@O, $h)
%rule released-quote(@O, @D, @K, @Prior)
  $done:@D $h:cai-head
%conditions
  ¬$.live-prefix(@O, $h),
  @K = "quote",
  @Prior = "yes" ∨ $done.tokens.present
```

The failed sentence ends before the recovery marker. Its final gap stays in the source range and drops out of verb comparison.

```jbogenbau
%rule damage-finish(@O, @D, @K, @X, @M, @Prior, @At)
  *failed-before(@O, @D, @K, @X, @Prior, separated-cai, *separated-cai, "written")
%conditions
  @K = "quote", @M = "written",
  $.tokens.present ∨ @At = "required"
%extend-rule damage-finish(@O, @D, @K, @X, @M, @Prior, @At)
  *failed-before(@O, @D, @K, @X, @Prior, separated-dai, *separated-dai, "written")
%conditions
  @K = "note", @M = "written",
  $.tokens.present ∨ @At = "required"
%extend-rule damage-finish(@O, @D, @K, @X, @M, @Prior, @At)
  *failed-before(@O, @D, @K, @X, @Prior, omitted-final-cai, *omitted-final-cai, "end")
%conditions
  @K = "quote", @M = "end",
  $.tokens.present ∨ @At = "required"
%rule failed-before(@O, @D, @K, @X, @Prior, @E, @ReadExit, @A)
  *failed-slot
%conditions
  $.following-tokens.parse(@E …).any($h ↦
    $.onward.parse(raw-slot(@O, @D, @K, @X, @Prior, *failed-slot, @E, @ReadExit, @A) …).any($r ↦
      $r.span.following-tokens = $h.span.following-tokens))

%rule failed-slot
  contained-gibberish [damage-separator]
%rule damage-separator
  {raw-gap-token}
%rule contained-gibberish
  [{_}] → {Gibberish, image: $.source-text}
%conditions
  ¬$.tokens.present ∨ ¬$.last-token.parse(raw-gap-token)
%warning "ungrammatical sentence in nested text"
```

The adapter and fixtures use [the damage roles](damage-roles.json) to find the warning bearer, strict sentence target and actual exit on the selected reading. Alternatives start at one and include extensions in source order. Term and argument positions start at zero. The strict attempt starts at the opening of the retained bearer in its actual slot. The selected outer call supplies the exit range.

## Differences from the staged grammar

Each sentence owns its recovery exits. A quote can release a head after it reads material. A note requires written DAI.
