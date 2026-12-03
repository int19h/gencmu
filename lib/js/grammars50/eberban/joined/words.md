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

<details><summary>Railroad diagrams of the 5 rules from <code>plain-item</code> to <code>spelling-item</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/plain-item.svg" alt="Railroad diagram of the rule plain-item"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/operand-item.svg" alt="Railroad diagram of the rule operand-item"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/compound-item.svg" alt="Railroad diagram of the rule compound-item"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/foreign-item.svg" alt="Railroad diagram of the rule foreign-item"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/spelling-item.svg" alt="Railroad diagram of the rule spelling-item"></p>
</details>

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

<details><summary>Railroad diagrams of the 14 rules from <code>run-char</code> to <code>raw-pause</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/run-char.svg" alt="Railroad diagram of the rule run-char"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/run-end.svg" alt="Railroad diagram of the rule run-end"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/space-unit.svg" alt="Railroad diagram of the rule space-unit"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/non-eberban-letter.svg" alt="Railroad diagram of the rule non-eberban-letter"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/space-open.svg" alt="Railroad diagram of the rule space-open"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/space-close.svg" alt="Railroad diagram of the rule space-close"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/gap.svg" alt="Railroad diagram of the rule gap"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/space-before.svg" alt="Railroad diagram of the rule space-before"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/space-after.svg" alt="Railroad diagram of the rule space-after"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/raw-gap-token.svg" alt="Railroad diagram of the rule raw-gap-token"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/external-gap.svg" alt="Railroad diagram of the rule external-gap"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/leading-gap.svg" alt="Railroad diagram of the rule leading-gap"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/recovery-pause.svg" alt="Railroad diagram of the rule recovery-pause"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/raw-pause.svg" alt="Railroad diagram of the rule raw-pause"></p>
</details>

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

<details><summary>Railroad diagrams of the 12 rules from <code>vowel</code> to <code>sonorant-triplet</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/vowel.svg" alt="Railroad diagram of the rule vowel"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/consonant.svg" alt="Railroad diagram of the rule consonant"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/sonorant.svg" alt="Railroad diagram of the rule sonorant"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ns-consonant.svg" alt="Railroad diagram of the rule ns-consonant"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/hyphen-misplaced.svg" alt="Railroad diagram of the rule hyphen-misplaced"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/vowels.svg" alt="Railroad diagram of the rule vowels"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/vhowels.svg" alt="Railroad diagram of the rule vhowels"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/initial-pair.svg" alt="Railroad diagram of the rule initial-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/medial-pair.svg" alt="Railroad diagram of the rule medial-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/root-triplet.svg" alt="Railroad diagram of the rule root-triplet"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/freeform-triplet.svg" alt="Railroad diagram of the rule freeform-triplet"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/sonorant-triplet.svg" alt="Railroad diagram of the rule sonorant-triplet"></p>
</details>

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

<details><summary>Railroad diagrams of the 53 rules from <code>particle-cv</code> to <code>final-sonorant</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/particle-cv.svg" alt="Railroad diagram of the rule particle-cv"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/particle-cv-except.svg" alt="Railroad diagram of the rule particle-cv-except"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/particle-cvv.svg" alt="Railroad diagram of the rule particle-cvv"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/particle-cvv-except.svg" alt="Railroad diagram of the rule particle-cvv-except"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/particle-exact.svg" alt="Railroad diagram of the rule particle-exact"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/mi-particle.svg" alt="Railroad diagram of the rule mi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/fi-particle.svg" alt="Railroad diagram of the rule fi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/vi-particle.svg" alt="Railroad diagram of the rule vi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/vei-particle.svg" alt="Railroad diagram of the rule vei-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ti-particle.svg" alt="Railroad diagram of the rule ti-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/si-particle.svg" alt="Railroad diagram of the rule si-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/zi-particle.svg" alt="Railroad diagram of the rule zi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ki-particle.svg" alt="Railroad diagram of the rule ki-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/gi-particle.svg" alt="Railroad diagram of the rule gi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/pi-particle.svg" alt="Railroad diagram of the rule pi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/pe-particle.svg" alt="Railroad diagram of the rule pe-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/pei-particle.svg" alt="Railroad diagram of the rule pei-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/pa-particle.svg" alt="Railroad diagram of the rule pa-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/po-particle.svg" alt="Railroad diagram of the rule po-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/pu-particle.svg" alt="Railroad diagram of the rule pu-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/bi-particle.svg" alt="Railroad diagram of the rule bi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/be-particle.svg" alt="Railroad diagram of the rule be-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ba-particle.svg" alt="Railroad diagram of the rule ba-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/bo-particle.svg" alt="Railroad diagram of the rule bo-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/bu-particle.svg" alt="Railroad diagram of the rule bu-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/di-particle.svg" alt="Railroad diagram of the rule di-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/de-particle.svg" alt="Railroad diagram of the rule de-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/da-particle.svg" alt="Railroad diagram of the rule da-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/dai-particle.svg" alt="Railroad diagram of the rule dai-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/do-particle.svg" alt="Railroad diagram of the rule do-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/du-particle.svg" alt="Railroad diagram of the rule du-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ci-particle.svg" alt="Railroad diagram of the rule ci-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ce-particle.svg" alt="Railroad diagram of the rule ce-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/cei-particle.svg" alt="Railroad diagram of the rule cei-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ca-particle.svg" alt="Railroad diagram of the rule ca-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/cai-particle.svg" alt="Railroad diagram of the rule cai-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/co-particle.svg" alt="Railroad diagram of the rule co-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/coi-particle.svg" alt="Railroad diagram of the rule coi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/cu-particle.svg" alt="Railroad diagram of the rule cu-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ji-particle.svg" alt="Railroad diagram of the rule ji-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/je-particle.svg" alt="Railroad diagram of the rule je-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ja-particle.svg" alt="Railroad diagram of the rule ja-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/jo-particle.svg" alt="Railroad diagram of the rule jo-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ju-particle.svg" alt="Railroad diagram of the rule ju-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ni-particle.svg" alt="Railroad diagram of the rule ni-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/a-particle.svg" alt="Railroad diagram of the rule a-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/o-particle.svg" alt="Railroad diagram of the rule o-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/particle-tail.svg" alt="Railroad diagram of the rule particle-tail"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/consonant-particle.svg" alt="Railroad diagram of the rule consonant-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/vowel-particle.svg" alt="Railroad diagram of the rule vowel-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/root-form.svg" alt="Railroad diagram of the rule root-form"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/root-middle.svg" alt="Railroad diagram of the rule root-middle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/final-sonorant.svg" alt="Railroad diagram of the rule final-sonorant"></p>
</details>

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

<details><summary>Railroad diagrams of the 13 rules from <code>plain-core</code> to <code>after-digit</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/plain-core.svg" alt="Railroad diagram of the rule plain-core"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/operand-core.svg" alt="Railroad diagram of the rule operand-core"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ordinary-core.svg" alt="Railroad diagram of the rule ordinary-core"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/run-start.svg" alt="Railroad diagram of the rule run-start"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/run-interior.svg" alt="Railroad diagram of the rule run-interior"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/first-word.svg" alt="Railroad diagram of the rule first-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/consonant-word.svg" alt="Railroad diagram of the rule consonant-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/later-word.svg" alt="Railroad diagram of the rule later-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/run-continues.svg" alt="Railroad diagram of the rule run-continues"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ni-word.svg" alt="Railroad diagram of the rule ni-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/vowel-particle-word.svg" alt="Railroad diagram of the rule vowel-particle-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/root-word.svg" alt="Railroad diagram of the rule root-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/after-digit.svg" alt="Railroad diagram of the rule after-digit"></p>
</details>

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

<details><summary>Railroad diagrams of the 12 rules from <code>prefix-content-word</code> to <code>pair-opener</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/prefix-content-word.svg" alt="Railroad diagram of the rule prefix-content-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/borrowing.svg" alt="Railroad diagram of the rule borrowing"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/freeform-variable.svg" alt="Railroad diagram of the rule freeform-variable"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/prefix-gap-of.svg" alt="Railroad diagram of the rule prefix-gap-of"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/freeform-gap.svg" alt="Railroad diagram of the rule freeform-gap"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/content.svg" alt="Railroad diagram of the rule content"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/content-onset.svg" alt="Railroad diagram of the rule content-onset"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/content-middle.svg" alt="Railroad diagram of the rule content-middle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/onset-cluster.svg" alt="Railroad diagram of the rule onset-cluster"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/split-cluster.svg" alt="Railroad diagram of the rule split-cluster"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/sonorant-pair.svg" alt="Railroad diagram of the rule sonorant-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/pair-opener.svg" alt="Railroad diagram of the rule pair-opener"></p>
</details>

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

<details><summary>Railroad diagrams of the 9 rules from <code>digit-word</code> to <code>ri-word</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/digit-word.svg" alt="Railroad diagram of the rule digit-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/digit-math.svg" alt="Railroad diagram of the rule digit-math"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/math-symbol.svg" alt="Railroad diagram of the rule math-symbol"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/math-space.svg" alt="Railroad diagram of the rule math-space"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/hesitation.svg" alt="Railroad diagram of the rule hesitation"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/eraser-core.svg" alt="Railroad diagram of the rule eraser-core"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/spaced-ra.svg" alt="Railroad diagram of the rule spaced-ra"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ra-word.svg" alt="Railroad diagram of the rule ra-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/ri-word.svg" alt="Railroad diagram of the rule ri-word"></p>
</details>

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

<details><summary>Railroad diagrams of the 9 rules from <code>compound-prefix</code> to <code>short-arity</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/compound-prefix.svg" alt="Railroad diagram of the rule compound-prefix"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/first-prefix.svg" alt="Railroad diagram of the rule first-prefix"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/attached-prefix.svg" alt="Railroad diagram of the rule attached-prefix"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/after-e.svg" alt="Railroad diagram of the rule after-e"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/after-i.svg" alt="Railroad diagram of the rule after-i"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/prefix-arity.svg" alt="Railroad diagram of the rule prefix-arity"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/attached-prefix.2.svg" alt="Railroad diagram of the rule attached-prefix"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/prefix-i-not-after-e.svg" alt="Railroad diagram of the rule prefix-i-not-after-e"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/after-arity.svg" alt="Railroad diagram of the rule after-arity"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/short-arity.svg" alt="Railroad diagram of the rule short-arity"></p>
</details>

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

<details><summary>Railroad diagrams of the 8 rules from <code>first-slot</code> to <code>component-particle</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/first-slot.svg" alt="Railroad diagram of the rule first-slot"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/later-slot.svg" alt="Railroad diagram of the rule later-slot"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/prefix-join.svg" alt="Railroad diagram of the rule prefix-join"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/attached-first.svg" alt="Railroad diagram of the rule attached-first"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/attached-later.svg" alt="Railroad diagram of the rule attached-later"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/spaced-component.svg" alt="Railroad diagram of the rule spaced-component"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/spaced-later.svg" alt="Railroad diagram of the rule spaced-later"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/component-particle.svg" alt="Railroad diagram of the rule component-particle"></p>
</details>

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

<details><summary>Railroad diagrams of the 9 rules from <code>compound</code> to <code>er-closer</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/compound.svg" alt="Railroad diagram of the rule compound"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/compound-tail.svg" alt="Railroad diagram of the rule compound-tail"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/joined-tail.svg" alt="Railroad diagram of the rule joined-tail"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/fixed-tail.svg" alt="Railroad diagram of the rule fixed-tail"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/compound-size.svg" alt="Railroad diagram of the rule compound-size"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/er-first.svg" alt="Railroad diagram of the rule er-first"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/er-component.svg" alt="Railroad diagram of the rule er-component"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/er-components.svg" alt="Railroad diagram of the rule er-components"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/er-closer.svg" alt="Railroad diagram of the rule er-closer"></p>
</details>

The cluster after a vowel can keep that vowel inside its word. The probe suppresses diagnostics while it tests the cluster.

```jbogenbau
%rule vowel-end
  ε
%conditions
  ¬$.preceding-tokens.parse(… vowel [_<Hyphen>]) ∨ ¬$.following-tokens.parse(sealed-word-cluster …)
```

<details><summary>Railroad diagram of <code>vowel-end</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/words/vowel-end.svg" alt="Railroad diagram of the rule vowel-end"></p>
</details>

## Differences from the staged grammar

A caller selects a word at its current position. A failed component opens a diagnostic trial at the compound.
