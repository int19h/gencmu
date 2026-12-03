# Words and layout

Each selected word advances over its trailing layout. Its primary supplies the word value and source range.

```jbogenbau
%unit Plain = plain-item
%default
%order leftmost-longest #·plain-core, lazy
%unit Operand = operand-item
%order leftmost-longest #·operand-core, lazy
%unit Whole = compound-item
%order leftmost-longest #·compound, lazy
%unit Foreign = foreign-item
%order leftmost-longest #·foreign-form, lazy
%unit Spelling = spelling-item
%order leftmost-longest #·spelling-form, lazy

%rule plain-item
  ^plain-core [external-gap]
%conditions
  ¬$.following-tokens.parse((raw-gap-token | hesitation) …)
%rule operand-item
  ^operand-core [external-gap]
%conditions
  ¬$.following-tokens.parse((raw-gap-token | hesitation) …)
%rule compound-item
  [hyphen-misplaced] ^compound [external-gap]
%conditions
  ¬$.following-tokens.parse((raw-gap-token | hesitation) …)
%rule foreign-item
  ^foreign-form [external-gap]
%conditions
  ¬$.following-tokens.parse((raw-gap-token | hesitation) …)
%rule spelling-item
  ^spelling-form [external-gap]
%conditions
  ¬$.following-tokens.parse((raw-gap-token | hesitation) …)
```

Word values join the values of their parts. Particle tags identify the grammatical family of each word.

```jbogenbau
%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}

%const $OUTPUTS {
  Word,
  Particle,
  Root,
  Borrowing,
  Freeform,
  Compound,
  Quote,
  RA,
  RI,
  Space,
  Stray-Prefix,
  Junk,
  *$FAMILIES
}

%const $FAMILIES {
  MI,
  FI,
  VI,
  VEI,
  TI,
  SI,
  ZI,
  KI,
  GI,
  PI,
  PE,
  PEI,
  PA,
  PO,
  PU,
  BI,
  BE,
  BA,
  BO,
  BU,
  DI,
  DE,
  DA,
  DAI,
  DO,
  DU,
  CI,
  CE,
  CEI,
  CA,
  CAI,
  CO,
  COI,
  CU,
  JI,
  JE,
  JA,
  JO,
  JU,
  NI,
  A,
  O
}
```

A free bracket separates words. A bracket inside a foreign word belongs to its payload. A hesitation needs a pause on each side.

```jbogenbau
%rule run-char
  | _<Letter>
  | _<Hyphen>

%rule run-end
  ε
%conditions
  ¬$.following-tokens.parse(run-char …)
%rule space-unit
  _<Space ¬Foreign-Letter>
  | *non-eberban-letter

%rule non-eberban-letter
  _<Space Foreign-Letter>
%warning "this letter is outside the Eberban alphabet"

%rule space-open
  _<Open>

%rule space-close
  _<Close>

%rule gap
  {space-unit | space-open | space-close | hesitation} → {Space, image: value: " "}

%rule space-before
  ε
%conditions
  $.preceded-by(⊢ | space-unit | space-open | space-close)

%rule space-after
  ε
%conditions
  $.followed-by(space-unit | space-open | space-close | ⊣)
%rule raw-gap-token
  | space-unit
  | space-open
  | space-close
%rule external-gap
  {raw-gap-token | hesitation}
%conditions
  ¬$.following-tokens.parse((raw-gap-token | hesitation) …)
%rule leading-gap
  *external-gap
%rule recovery-pause
  | space-before
  | raw-pause
%rule raw-pause
  ε
%conditions
  $.preceding-tokens.parse(… raw-gap-token),
  ¬$.preceded-by(space-unit | space-close | space-open | foreign-item)
```

The alphabet distinguishes vowels, sonorants and other consonants. The pair tables restrict the clusters that can start or continue a root.

```jbogenbau
%rule vowel
  _<Letter Vowel>

%rule consonant
  _<Letter Consonant>

%rule sonorant
  _<Letter Sonorant>

%rule ns-consonant
  _<Letter Consonant ¬Sonorant>

%rule hyphen-misplaced
  _<Hyphen>
%warning "this hyphen stands outside a recommended position"

%rule vowels
  | $v:vowel → {last: $v'value}
  | vowels $v:vowel → {last: $v'value}
  | $a:vowels _<Hyphen> $b:vowel → {last: $b'value}
%conditions
  $a'last ≠ $b'value

%rule vhowels
  vowels [{[_<Hyphen>] _<Letter H> [hyphen-misplaced] vowels}]

%const $INITIAL-PAIRS [
  "bj", "bz", "dj", "dz", "gj", "gz", "vj", "vz", "fc", "fs", "kc", "ks", "pc", "ps", "tc", "ts",
  "jb", "jd", "jg", "jv", "jm", "zb", "zd", "zg", "zv", "zm",
  "cf", "ck", "cp", "ct", "cm", "sf", "sk", "sp", "st", "sm"
]

%const $MEDIAL-PAIRS [
  "bd", "bg", "bv", "db", "dg", "dv", "gb", "gd", "gv", "vb", "vd", "vg", "bm", "dm", "gm", "vm",
  "fk", "fp", "ft", "kf", "kp", "kt", "pf", "pk", "pt", "tf", "tk", "tp", "fm", "km", "pm", "tm",
  "bl", "br", "bn", "cl", "cr", "cn", "dl", "dr", "dn", "fl", "fr", "fn", "gl", "gr", "gn",
  "jl", "jr", "jn", "kl", "kr", "kn", "ml", "mr", "mn", "pl", "pr", "pn", "sl", "sr", "sn",
  "tl", "tr", "tn", "vl", "vr", "vn", "zl", "zr", "zn", "nl", "nr", "ln", "rn"
]

%const $PAIRS [*$MEDIAL-PAIRS, *$INITIAL-PAIRS]

%const $LIQUIDS ["r", "l"]

%const $NOT-BEFORE-LIQUID ["m", "n", "r", "l"]

%rule initial-pair
  $x:consonant [hyphen-misplaced] $y:consonant
%conditions
  $x'value ++ $y'value ∈ $INITIAL-PAIRS

%rule medial-pair
  $x:consonant [_<Hyphen>] $y:consonant
%conditions
  $x'value ++ $y'value ∈ $MEDIAL-PAIRS

%rule root-triplet
  $x:consonant [_<Hyphen>] $y:consonant [hyphen-misplaced] $z:consonant
%conditions
  $x'value ++ $y'value ∈ $MEDIAL-PAIRS ∧ $y'value ++ $z'value ∈ $INITIAL-PAIRS ∨
    ($x'value ++ $y'value ∈ $MEDIAL-PAIRS ∨ $x'value ++ $y'value ∈ $INITIAL-PAIRS) ∧
      $y'value ∉ $NOT-BEFORE-LIQUID ∧ $z'value ∈ $LIQUIDS

%rule freeform-triplet
  | root-triplet
  | sonorant-triplet

%rule sonorant-triplet
  sonorant [_<Hyphen>] $y:ns-consonant [hyphen-misplaced] $z:consonant
%conditions
  $y'value ++ $z'value ∈ $INITIAL-PAIRS ∨ $y'value ++ $z'value ∈ $MEDIAL-PAIRS ∧ $z'Sonorant
```

The first consonant and vowels select the particle family. A root needs a cluster, a middle syllable or a final sonorant.

```jbogenbau
%rule particle-cv(@Consonant, @Family)
  ns-consonant=@Consonant [hyphen-misplaced] vhowels → {*@Family}

%rule particle-cv-except(@Consonant, @Except, @Family)
  ns-consonant=@Consonant [hyphen-misplaced] $v:vhowels → {*@Family}
%conditions
  $v'value ≠ @Except

%rule particle-cvv(@Consonant, @Vowel, @Family)
  ns-consonant=@Consonant [hyphen-misplaced] $v:vhowels → {*@Family}
%conditions
  $v.parse(vowel=@Vowel …)

%rule particle-cvv-except(@Consonant, @Vowel, @Except, @Family)
  ns-consonant=@Consonant [hyphen-misplaced] $v:vhowels → {*@Family}
%conditions
  $v.parse(vowel=@Vowel …),
  $v'value ≠ @Except

%rule particle-exact(@Consonant, @Vowels, @Family)
  ns-consonant=@Consonant [hyphen-misplaced] $v:vhowels → {*@Family}
%conditions
  $v'value = @Vowels

%rule mi-particle = particle-cv("m", = {MI})

%rule fi-particle = particle-cv("f", = {FI})

%rule vi-particle = particle-cv-except("v", "ei", = {VI})

%rule vei-particle = particle-exact("v", "ei", = {VEI})

%rule ti-particle = particle-cv("t", = {TI})

%rule si-particle = particle-cv("s", = {SI})

%rule zi-particle = particle-cv("z", = {ZI})

%rule ki-particle = particle-cv("k", = {KI})

%rule gi-particle = particle-cv("g", = {GI})

%rule pi-particle = particle-cvv("p", "i", = {PI})

%rule pe-particle = particle-cvv-except("p", "e", "ei", = {PE})

%rule pei-particle = particle-exact("p", "ei", = {PEI})

%rule pa-particle = particle-cvv("p", "a", = {PA})

%rule po-particle = particle-cvv("p", "o", = {PO})

%rule pu-particle = particle-cvv("p", "u", = {PU})

%rule bi-particle = particle-cvv("b", "i", = {BI})

%rule be-particle = particle-cvv("b", "e", = {BE})

%rule ba-particle = particle-cvv("b", "a", = {BA})

%rule bo-particle = particle-cvv("b", "o", = {BO})

%rule bu-particle = particle-cvv("b", "u", = {BU})

%rule di-particle = particle-cvv("d", "i", = {DI})

%rule de-particle = particle-cvv("d", "e", = {DE})

%rule da-particle = particle-cvv-except("d", "a", "ai", = {DA})

%rule dai-particle = particle-exact("d", "ai", = {DAI})

%rule do-particle = particle-cvv("d", "o", = {DO})

%rule du-particle = particle-cvv("d", "u", = {DU})

%rule ci-particle = particle-cvv("c", "i", = {CI})

%rule ce-particle = particle-cvv-except("c", "e", "ei", = {CE})

%rule cei-particle = particle-exact("c", "ei", = {CEI})

%rule ca-particle = particle-cvv-except("c", "a", "ai", = {CA})

%rule cai-particle = particle-exact("c", "ai", = {CAI})

%rule co-particle = particle-cvv-except("c", "o", "oi", = {CO})

%rule coi-particle = particle-exact("c", "oi", = {COI})

%rule cu-particle = particle-cvv("c", "u", = {CU})

%rule ji-particle = particle-cvv("j", "i", = {JI})

%rule je-particle = particle-cvv("j", "e", = {JE})

%rule ja-particle = particle-cvv("j", "a", = {JA})

%rule jo-particle = particle-cvv("j", "o", = {JO})

%rule ju-particle = particle-cvv("j", "u", = {JU})

%rule ni-particle
  _<Letter>="n" [hyphen-misplaced] vhowels particle-tail → {NI}

%rule a-particle
  $v:vhowels particle-tail → {A}
%conditions
  $v.parse(vowel="a" …)

%rule o-particle
  $v:vhowels particle-tail → {O}
%conditions
  $v.parse(vowel="o" …)

%rule particle-tail
  [{[_<Hyphen>] sonorant [hyphen-misplaced] vhowels}] [[hyphen-misplaced] sonorant]

%rule consonant-particle
  | mi-particle
  | fi-particle
  | vi-particle
  | vei-particle
  | ti-particle
  | si-particle
  | zi-particle
  | ki-particle
  | gi-particle
  | pi-particle
  | pe-particle
  | pei-particle
  | pa-particle
  | po-particle
  | pu-particle
  | bi-particle
  | be-particle
  | ba-particle
  | bo-particle
  | bu-particle
  | di-particle
  | de-particle
  | da-particle
  | dai-particle
  | do-particle
  | du-particle
  | ci-particle
  | ce-particle
  | cei-particle
  | ca-particle
  | cai-particle
  | co-particle
  | coi-particle
  | cu-particle
  | ji-particle
  | je-particle
  | ja-particle
  | jo-particle
  | ju-particle

%rule vowel-particle
  | a-particle
  | o-particle

%rule root-form
  | ns-consonant [hyphen-misplaced] vhowels {root-middle}
    [final-sonorant]
  | ns-consonant [hyphen-misplaced] vhowels final-sonorant
  | initial-pair [hyphen-misplaced] vhowels [{root-middle}]
    [final-sonorant]

%rule root-middle
  | [_<Hyphen>] sonorant [hyphen-misplaced] vhowels
  | [hyphen-misplaced] medial-pair [hyphen-misplaced] vhowels
  | [hyphen-misplaced] root-triplet [hyphen-misplaced] vhowels

%rule final-sonorant
  [hyphen-misplaced] sonorant
```

A run starts at a word boundary. Inside a run, only a consonant can start the next ordinary word. A quoted operand uses the same division.

```jbogenbau
%rule plain-core
  | ordinary-core
  | run-start ^freeform-variable
%diagnose word-fault

%rule operand-core
  ordinary-core
%diagnose word-fault

%rule ordinary-core
  | run-start [hyphen-misplaced] ^first-word
  | run-interior ^later-word
  | digit-word
  | run-start ^borrowing
  | eraser-core

%rule run-start
  ε
%conditions
  ¬$.preceding-tokens.parse(… run-char) ∨ $.preceding-tokens.parse(… after-digit) ∨
    $.preceded-by(foreign-item)

%rule run-interior
  ε
%conditions
  ¬$.parse(run-start)

%rule first-word
  | consonant-word
  | vowel-particle-word
  | ni-word

%rule consonant-word
  | root-word
  | component-particle

%rule later-word
  run-continues ^consonant-word
%rule run-continues
  ε
%conditions
  ¬$.following-tokens.parse(_<Letter H> …) ∨ $.preceding-tokens.parse(… after-digit)
%rule ni-word
  $p:ni-particle [hyphen-misplaced] vowel-end word-boundary
      → {Word, Particle, *$p.flags}
%conditions
  ¬$.preceding-tokens.parse(… after-digit)

%rule vowel-particle-word
  $p:vowel-particle [hyphen-misplaced] vowel-end word-boundary
      → {Word, Particle, *$p.flags}
%conditions
  ¬$.preceding-tokens.parse(… after-digit)

%rule root-word
  root-form [hyphen-misplaced] vowel-end word-boundary → {Word, Root}
%rule after-digit
  _<Digit> [_<Hyphen>]
```

Borrowings start with u. Freeform variables start with i. A prefix can own a gap before the rest of its word.

```jbogenbau
%rule prefix-content-word(@Prefix, @Kind)
  [hyphen-misplaced] $p:_<Letter>=@Prefix prefix-gap-of(@Prefix) content [hyphen-misplaced]
    space-after
      → {Word, *@Kind}
%conditions
  ¬$p.preceding-tokens.parse(… after-digit)

%rule borrowing = prefix-content-word("u", = {Borrowing})

%rule freeform-variable = prefix-content-word("i", = {Freeform})

%rule prefix-gap-of(@Prefix)
  [freeform-gap] [$h:hyphen-misplaced]
      → {
          $.following-tokens.parse(_<Letter>=@Prefix …)? value: "'",
          $.following-tokens.parse(_<Letter>=@Prefix …)? image: "'" ++ $h!'image.join()
        }

%rule freeform-gap
  gap → {image: value: ""}

%rule content
  [content-onset] vhowels [{content-middle vhowels}] [[hyphen-misplaced] consonant]

%rule content-onset
  (onset-cluster | split-cluster | _<Letter H>) [hyphen-misplaced]

%rule content-middle
  | [_<Hyphen>] onset-cluster [hyphen-misplaced]
  | [hyphen-misplaced] split-cluster [hyphen-misplaced]

%rule onset-cluster
  | initial-pair
  | consonant

%rule split-cluster
  | freeform-triplet
  | medial-pair
  | sonorant-pair

%rule sonorant-pair
  $x:pair-opener [_<Hyphen>] $y:consonant
%conditions
  $x'value ++ $y'value ∉ $MEDIAL-PAIRS,
  $x'value ≠ $y'value

%rule pair-opener
  sonorant
  | _<Letter>="m"
```

A digit takes its spoken value from the letters stage. Each eraser needs physical pauses around its block.

```jbogenbau
%rule digit-word
  [$l:hyphen-misplaced] ^$d:_<Digit> [$t:hyphen-misplaced] digit-math → {Word, Particle, TI}
%conditions
  $l.all(¬.preceding-tokens.parse(… _<Hyphen>)),
  $t.all(¬.following-tokens.parse(_<Hyphen> …))

%rule digit-math
  [$m:math-symbol]
%conditions
  $m ∨ ¬$.following-tokens.parse(math-space …)

%rule math-symbol
  ε
%conditions
  $.following-tokens.parse(math-space …)
%warning "a mathematical symbol follows this digit"

%rule math-space
  _<Space Math-Symbol>
%rule hesitation
  space-before _<Letter>="n" space-after
%erased
%rule eraser-core
  | recovery-pause {ra-word} space-after → {Word, RA}
  | space-before ^ri-word space-after

%rule spaced-ra
  {RA}
%conditions
  ¬$.following-tokens.parse(RA …)
%rule ra-word
  _<Letter>="r" [hyphen-misplaced] _<Letter>="a" → {Word, RA}

%rule ri-word
  _<Letter>="r" [hyphen-misplaced] _<Letter>="i" → {Word, RI}
```

The letters after a compound prefix determine its arity. The first component cannot shorten the prefix by borrowing its last letter.

```jbogenbau
%rule compound-prefix
  | first-prefix
  | attached-prefix

%rule first-prefix → {¬$.following-tokens.parse([_<Hyphen>] _<Letter> …)? Standalone}
  | _<Letter>="e" short-arity → {E-PREFIX}
  | _<Letter>="e" [hyphen-misplaced] $a:prefix-arity → {*$a.flags}
%conditions
  ¬$.preceding-tokens.parse(… after-digit),
  ¬$.preceding-tokens.parse(… _<Letter> [_<Hyphen>])

%rule attached-prefix
  | $e:_<Letter>="e" short-arity → {E-PREFIX}
  | $e:_<Letter>="e" [hyphen-misplaced] $a:prefix-arity → {*$a.flags}
  | $i:_<Letter>="i" short-arity → {E-PREFIX}
  | $i:_<Letter>="i" [hyphen-misplaced] $a:prefix-arity → {*$a.flags}
%conditions
  $e.preceding-tokens.parse(… (after-e | after-i | after-arity)),
  $i.preceding-tokens.parse(… after-e)

%rule after-e
  _<Letter>="e" [_<Hyphen>]

%rule after-i
  _<Letter>="i" [_<Hyphen>]

%rule prefix-arity
  | _<Letter>="n" → {EN-PREFIX}
  | _<Letter>="r" → {ER-PREFIX}

%extend-rule attached-prefix
  *prefix-i-not-after-e

%rule prefix-i-not-after-e
  | $i:_<Letter>="i" short-arity → {E-PREFIX}
  | $i:_<Letter>="i" [hyphen-misplaced] $a:prefix-arity → {*$a.flags}
%conditions
  $i.preceding-tokens.parse(… (after-arity | after-i))
%warning "an attached i follows a prefix other than e"

%rule after-arity
  prefix-arity [_<Hyphen>]
%rule short-arity
  ε
%conditions
  ¬$.following-tokens.parse([_<Hyphen>] prefix-arity …)
```

Each slot selects its own component. A join advances the reader to that component. The word itself supplies the value.

```jbogenbau
%unit First = first-slot
%order leftmost-longest #·root-word, lazy
%unit Later = later-slot
%order leftmost-longest #·root-word, lazy
%unit ErFirst = er-first
%order lazy
%unit ErPart = er-component
%order lazy
%rule first-slot
  | [hyphen-misplaced] ^attached-first
  | ^digit-word
  | ^borrowing
  | [hyphen-misplaced] gap ^spaced-component
%diagnose component-fault

%rule later-slot
  | ^attached-later
  | gap ^spaced-later
%diagnose component-fault

%rule prefix-join
  [hyphen-misplaced] [gap [hyphen-misplaced]]

%rule attached-first
  | vowel-particle-word
  | component-particle
  | root-word

%rule attached-later
  | run-continues ^consonant-word
  | digit-word

%rule spaced-component
  | [hyphen-misplaced] ^first-word
  | digit-word
  | borrowing

%rule spaced-later
  | spaced-component
  | [hyphen-misplaced] ^compound

%rule component-particle
  $p:consonant-particle [hyphen-misplaced] vowel-end word-boundary
      → {Word, Particle, *$p.flags}
```

Compound values record the component words and their order. A standalone e closes an er list. Its length controls the size warning.

```jbogenbau
%rule compound
  $t:compound-tail
      → {
          Word,
          Compound,
          $t'Spaced-E,
          image: value: "e" ++ $t'value,
          $t.has-value(attached)? attached: "e" ++ $t'attached
        }

%diagnose stray-compound

%rule compound-tail
  | fixed-tail
  | $p:compound-prefix<E-PREFIX> prefix-join $n:joined-tail $b:Later<Word>
      → {$p'Standalone? Spaced-E, value: "i" ++ $n'value ++ " " ++ $b'value}

%rule joined-tail
  | fixed-tail
  | $p:compound-prefix<E-PREFIX> prefix-join $n:compound-tail $b:Later<Word>
      → {$p'Standalone? Spaced-E, value: "e" ++ $n'value ++ " " ++ $b'value}

%rule fixed-tail
  | $p:compound-prefix<E-PREFIX> $a:First<Word> $b:Later<Word>
      → {
          $p'Standalone? Spaced-E,
          value: " " ++ $a'value ++ " " ++ $b'value,
          attached: $a'value ++ " " ++ $b'value
        }
  | compound-prefix<EN-PREFIX> $a:First<Word> $b:Later<Word> $c:Later<Word>
      → {value: "n " ++ $a'value ++ " " ++ $b'value ++ " " ++ $c'value}
  | compound-prefix<EN-PREFIX> prefix-join $n:compound-tail $b:Later<Word> $c:Later<Word>
      → {value: "ne" ++ $n'value ++ " " ++ $b'value ++ " " ++ $c'value}
  | compound-prefix<ER-PREFIX> $r:er-components er-closer → {value: "r" ++ $r'value ++ " e"}
  | *compound-size
%conditions
  $r'size = 4

%rule compound-size
  compound-prefix<ER-PREFIX> $l:er-components er-closer → {value: "r" ++ $l'value ++ " e"}
%conditions
  $l'size < 4
%warning "this er compound has three components or fewer"
%rule er-first
  | ^$c:First<Word> → {Component, value: " " ++ $c'value}
  | prefix-join ^$n:compound-tail<¬Spaced-E> → {Component, value: "e" ++ $n'value}

%rule er-component
  ^$c:Later<Word ¬Spaced-E>
      → {Component, value: " " ++ ($c.has-value(attached) ? $c'attached | $c'value)}
%rule er-components
  | ErFirst<Component> → {size: 1}
  | $l:er-components ErPart<Component> → {size: ($l'size + 1).at-most(4)}
%rule er-closer
  $g:gap [hyphen-misplaced] $e:_<Letter>="e" [hyphen-misplaced] run-end
```

The cluster after a vowel can keep that vowel inside its word. The probe suppresses diagnostics while it tests the cluster.

```jbogenbau
%rule vowel-end
  ε
%conditions
  ¬$.preceding-tokens.parse(… vowel [_<Hyphen>]) ∨ ¬$.following-tokens.parse(sealed-word-cluster …)
```

## Differences from the staged grammar

A caller selects a word at its current position. A failed component opens a diagnostic trial at the compound.
