# Diagnostics

A failed word retries the particle, root and prefix shapes at its entry. A specific faulty word takes precedence over an unclassified run.

```jbogenbau
%rule component-fault
  [gap] *word-fault

%rule word-fault
  (fault-word-shape ≻ junk-run)
%rule fault-word-shape
  | run-start [hyphen-misplaced] ^fault-first-word
  | run-interior run-continues ^fault-consonant-word
  | run-start ^trial-borrowing
  | run-start ^trial-freeform-variable
%rule fault-first-word
  | fault-consonant-word
  | trial-ni-word
  | trial-vowel-particle-word
%rule fault-consonant-word
  | trial-root-word
  | trial-component-particle

%rule junk-run
  {run-char} run-end → {Junk, value: $.decomposed-source-text, image: $.source-text}
%conditions
  ¬$.parse(_<Hyphen>) ∨
    ¬$.preceding-tokens.parse(… _<Digit>) ∧ ¬$.following-tokens.parse(_<Digit> …)
%error "the run " ++ $.source-text ++ " has no word reading"
%rule trial-particle-cv(@Consonant, @Family)
  ns-consonant=@Consonant recovering-gap(hyphen-misplaced) recovering-vhowels → {*@Family}

%rule trial-particle-cv-except(@Consonant, @Except, @Family)
  ns-consonant=@Consonant recovering-gap(hyphen-misplaced) $v:recovering-vhowels → {*@Family}
%conditions
  $v'value ≠ @Except

%rule trial-particle-cvv(@Consonant, @Vowel, @Family)
  ns-consonant=@Consonant recovering-gap(hyphen-misplaced) $v:recovering-vhowels → {*@Family}
%conditions
  $v.parse(vowel=@Vowel …)

%rule trial-particle-cvv-except(@Consonant, @Vowel, @Except, @Family)
  ns-consonant=@Consonant recovering-gap(hyphen-misplaced) $v:recovering-vhowels → {*@Family}
%conditions
  $v.parse(vowel=@Vowel …),
  $v'value ≠ @Except

%rule trial-particle-exact(@Consonant, @Vowels, @Family)
  ns-consonant=@Consonant recovering-gap(hyphen-misplaced) $v:recovering-vhowels → {*@Family}
%conditions
  $v'value = @Vowels

%rule trial-mi-particle = trial-particle-cv("m", = {MI})

%rule trial-fi-particle = trial-particle-cv("f", = {FI})

%rule trial-vi-particle = trial-particle-cv-except("v", "ei", = {VI})

%rule trial-vei-particle = trial-particle-exact("v", "ei", = {VEI})

%rule trial-ti-particle = trial-particle-cv("t", = {TI})

%rule trial-si-particle = trial-particle-cv("s", = {SI})

%rule trial-zi-particle = trial-particle-cv("z", = {ZI})

%rule trial-ki-particle = trial-particle-cv("k", = {KI})

%rule trial-gi-particle = trial-particle-cv("g", = {GI})

%rule trial-pi-particle = trial-particle-cvv("p", "i", = {PI})

%rule trial-pe-particle = trial-particle-cvv-except("p", "e", "ei", = {PE})

%rule trial-pei-particle = trial-particle-exact("p", "ei", = {PEI})

%rule trial-pa-particle = trial-particle-cvv("p", "a", = {PA})

%rule trial-po-particle = trial-particle-cvv("p", "o", = {PO})

%rule trial-pu-particle = trial-particle-cvv("p", "u", = {PU})

%rule trial-bi-particle = trial-particle-cvv("b", "i", = {BI})

%rule trial-be-particle = trial-particle-cvv("b", "e", = {BE})

%rule trial-ba-particle = trial-particle-cvv("b", "a", = {BA})

%rule trial-bo-particle = trial-particle-cvv("b", "o", = {BO})

%rule trial-bu-particle = trial-particle-cvv("b", "u", = {BU})

%rule trial-di-particle = trial-particle-cvv("d", "i", = {DI})

%rule trial-de-particle = trial-particle-cvv("d", "e", = {DE})

%rule trial-da-particle = trial-particle-cvv-except("d", "a", "ai", = {DA})

%rule trial-dai-particle = trial-particle-exact("d", "ai", = {DAI})

%rule trial-do-particle = trial-particle-cvv("d", "o", = {DO})

%rule trial-du-particle = trial-particle-cvv("d", "u", = {DU})

%rule trial-ci-particle = trial-particle-cvv("c", "i", = {CI})

%rule trial-ce-particle = trial-particle-cvv-except("c", "e", "ei", = {CE})

%rule trial-cei-particle = trial-particle-exact("c", "ei", = {CEI})

%rule trial-ca-particle = trial-particle-cvv-except("c", "a", "ai", = {CA})

%rule trial-cai-particle = trial-particle-exact("c", "ai", = {CAI})

%rule trial-co-particle = trial-particle-cvv-except("c", "o", "oi", = {CO})

%rule trial-coi-particle = trial-particle-exact("c", "oi", = {COI})

%rule trial-cu-particle = trial-particle-cvv("c", "u", = {CU})

%rule trial-ji-particle = trial-particle-cvv("j", "i", = {JI})

%rule trial-je-particle = trial-particle-cvv("j", "e", = {JE})

%rule trial-ja-particle = trial-particle-cvv("j", "a", = {JA})

%rule trial-jo-particle = trial-particle-cvv("j", "o", = {JO})

%rule trial-ju-particle = trial-particle-cvv("j", "u", = {JU})

%rule trial-ni-particle
  _<Letter>="n" recovering-gap(hyphen-misplaced) recovering-vhowels recovering-particle-tail → {NI}

%rule trial-a-particle
  $v:recovering-vhowels recovering-particle-tail → {A}
%conditions
  $v.parse(vowel="a" …)

%rule trial-o-particle
  $v:recovering-vhowels recovering-particle-tail → {O}
%conditions
  $v.parse(vowel="o" …)


%rule trial-consonant-particle
  | trial-mi-particle
  | trial-fi-particle
  | trial-vi-particle
  | trial-vei-particle
  | trial-ti-particle
  | trial-si-particle
  | trial-zi-particle
  | trial-ki-particle
  | trial-gi-particle
  | trial-pi-particle
  | trial-pe-particle
  | trial-pei-particle
  | trial-pa-particle
  | trial-po-particle
  | trial-pu-particle
  | trial-bi-particle
  | trial-be-particle
  | trial-ba-particle
  | trial-bo-particle
  | trial-bu-particle
  | trial-di-particle
  | trial-de-particle
  | trial-da-particle
  | trial-dai-particle
  | trial-do-particle
  | trial-du-particle
  | trial-ci-particle
  | trial-ce-particle
  | trial-cei-particle
  | trial-ca-particle
  | trial-cai-particle
  | trial-co-particle
  | trial-coi-particle
  | trial-cu-particle
  | trial-ji-particle
  | trial-je-particle
  | trial-ja-particle
  | trial-jo-particle
  | trial-ju-particle

%rule trial-vowel-particle
  | trial-a-particle
  | trial-o-particle
%rule trial-ni-word
  *h-before-word $p:trial-ni-particle *h-after-word [hyphen-misplaced]
      → {Word, Particle, *$p.flags}
%conditions
  ¬$.preceding-tokens.parse(… after-digit)

%rule trial-vowel-particle-word
  *h-before-word $p:trial-vowel-particle *h-after-word [hyphen-misplaced]
      → {Word, Particle, *$p.flags}
%conditions
  ¬$.preceding-tokens.parse(… after-digit)

%rule trial-root-word
  recovering-root [hyphen-misplaced] → {Word, Root}
%rule trial-prefix-content-word(@Prefix, @Kind)
  [hyphen-misplaced] $p:_<Letter>=@Prefix prefix-gap-of(@Prefix)
    recovering-content [hyphen-misplaced]
    space-after
      → {Word, *@Kind}
%conditions
  ¬$p.preceding-tokens.parse(… after-digit)

%rule trial-borrowing = trial-prefix-content-word("u", = {Borrowing})

%rule trial-freeform-variable = trial-prefix-content-word("i", = {Freeform})
%rule trial-component-particle
  *h-before-word $p:trial-consonant-particle *h-after-word [hyphen-misplaced]
      → {Word, Particle, *$p.flags}
```

The diagnostic reader retains stray h letters at word edges and joins. Several faults can belong to one word.

```jbogenbau
%rule h-before-word
  [{h-not-between-vowels [hyphen-misplaced]}]

%rule h-after-word
  [{[hyphen-misplaced] h-not-between-vowels}]

%rule recovering-gap(@Hyphen)
  [@Hyphen] [{h-not-between-vowels [hyphen-misplaced]}]

%rule recovering-initial-pair
  $x:consonant recovering-gap(hyphen-misplaced) $y:consonant
%conditions
  $x'value ++ $y'value ∈ $INITIAL-PAIRS

%rule recovering-medial-pair
  $x:consonant recovering-gap(_<Hyphen>) $y:consonant
%conditions
  $x'value ++ $y'value ∈ $MEDIAL-PAIRS

%rule recovering-sonorant-pair
  $x:pair-opener recovering-gap(_<Hyphen>) $y:consonant
%conditions
  $x'value ++ $y'value ∉ $MEDIAL-PAIRS,
  $x'value ≠ $y'value

%rule recovering-root-triplet
  $x:consonant recovering-gap(_<Hyphen>) $y:consonant
    recovering-gap(hyphen-misplaced) $z:consonant
%conditions
  $x'value ++ $y'value ∈ $MEDIAL-PAIRS ∧ $y'value ++ $z'value ∈ $INITIAL-PAIRS ∨
    ($x'value ++ $y'value ∈ $MEDIAL-PAIRS ∨ $x'value ++ $y'value ∈ $INITIAL-PAIRS) ∧
      $y'value ∉ $NOT-BEFORE-LIQUID ∧ $z'value ∈ $LIQUIDS

%rule recovering-freeform-triplet
  | recovering-root-triplet
  | sonorant recovering-gap(_<Hyphen>) $y:ns-consonant
      recovering-gap(hyphen-misplaced) $z:consonant
%conditions
  $y'value ++ $z'value ∈ $INITIAL-PAIRS ∨ $y'value ++ $z'value ∈ $MEDIAL-PAIRS ∧ $z'Sonorant

%rule recovering-final-sonorant
  recovering-gap(hyphen-misplaced) sonorant
```

A malformed root keeps its medial clusters. The sealed cluster probe tests the next boundary without publishing the cluster error.

```jbogenbau
%rule recovering-root
  | *h-before-word ns-consonant
      recovering-gap(hyphen-misplaced) recovering-vhowels {recovering-root-middle}
      [recovering-final-sonorant] *h-after-word
  | *h-before-word ns-consonant
      recovering-gap(hyphen-misplaced) recovering-vhowels recovering-final-sonorant *h-after-word
  | *h-before-word recovering-root-onset
      recovering-gap(hyphen-misplaced) recovering-vhowels [{recovering-root-middle}]
      [recovering-final-sonorant] *h-after-word
  | *h-before-word bare-root-piece
      *h-after-word bare-root-end

%extend-rule recovering-root
  | *h-before-word ns-consonant
      recovering-gap(hyphen-misplaced) recovering-vhowels [{recovering-root-middle}]
      middle-gap inner-long-cluster *h-after-word bare-root-end
  | *h-before-word recovering-root-onset
      recovering-gap(hyphen-misplaced) recovering-vhowels [{recovering-root-middle}]
      middle-gap inner-long-cluster *h-after-word bare-root-end

%rule bare-root-piece
  vowel-end root-starts-with-medial-pair
%conditions
  ¬$.first-token.flags'Sonorant

%extend-rule bare-root-piece
  vowel-end quadruplet
%conditions
  ¬$.first-token.flags'Sonorant

%rule bare-root-end
  ε
%conditions
  ¬$.following-tokens.parse([_<Hyphen>] _<Letter> …)

%rule recovering-root-onset
  | recovering-initial-pair
  | faulty-root-onset

%rule faulty-root-onset
  vowel-end faulty-onset-cluster
%conditions
  ¬$.first-token.flags'Sonorant

%rule faulty-onset-cluster
  | (faulty-pair ≻ invalid-medial-pair)
  | root-starts-with-medial-pair [recovering-gap(_<Hyphen>) consonant]
  | faulty-root-triplet
  | faulty-long-cluster

%rule recovering-root-middle
  | recovering-gap(_<Hyphen>) sonorant recovering-gap(hyphen-misplaced) recovering-vhowels
  | middle-gap (recovering-medial-pair | recovering-root-triplet | inner-faulty-cluster)
      recovering-gap(hyphen-misplaced) recovering-vhowels

%rule word-cluster
  | recovering-medial-pair
  | recovering-root-triplet

%rule sealed-word-cluster
  word-cluster
%erased



%rule inner-faulty-cluster
  | faulty-root-triplet
  | faulty-long-cluster
%conditions
  $.parse(sealed-word-cluster …)

%rule inner-long-cluster
  faulty-long-cluster
%conditions
  $.parse(sealed-word-cluster …)

%rule middle-gap
  $g:recovering-gap(hyphen-misplaced)
%conditions
  ¬$g.parse(… _<Letter H> …) ∨ $g.following-tokens.parse(sonorant …)

%rule faulty-root-triplet
  triplet-middle-m ≻ triplet-root-first-pair ≻ triplet-root-shape
```

A borrowing or freeform can contain an invalid consonant ending. Its diagnostic keeps the original letters.

```jbogenbau
%rule recovering-content
  | *h-before-word [recovering-content-onset] recovering-vhowels
      [{recovering-content-middle recovering-vhowels}]
      [[hyphen-misplaced] (consonant | faulty-ending)]
      *h-after-word
  | *h-before-word (faulty-long-cluster ≻ faulty-ending)
      *h-after-word

%rule recovering-content-onset
  (recovering-initial-pair | consonant | recovering-split-cluster | faulty-pair
    | faulty-long-cluster | _<Letter H>) recovering-gap(hyphen-misplaced)

%rule recovering-content-middle
  | recovering-gap(_<Hyphen>) (recovering-initial-pair | consonant) recovering-gap(hyphen-misplaced)
  | recovering-gap(hyphen-misplaced)
      (recovering-split-cluster | faulty-pair | faulty-long-cluster)
      recovering-gap(hyphen-misplaced)

%rule recovering-split-cluster
  | recovering-freeform-triplet
  | recovering-medial-pair
  | recovering-sonorant-pair
  | sonorant recovering-gap(_<Hyphen>) faulty-pair
  | faulty-freeform-triplet

%rule faulty-freeform-triplet
  triplet-middle-m ≻ triplet-yz-sonorant-x ≻ triplet-freeform-first-pair ≻ triplet-freeform-shape

%rule freeform-ending-boundary
  [{[_<Hyphen>] _<Letter H>}] [_<Hyphen>] run-end

%rule faulty-ending
  (faulty-pair ≻ freeform-multi-consonant-ending)
%conditions
  $.following-tokens.parse(freeform-ending-boundary …)

%rule freeform-multi-consonant-ending
  consonant [_<Hyphen>] consonant [{[_<Hyphen>] consonant}]
%error "the ending " ++ $.source-text ++ " has more than one consonant"
```

A repeated vowel across a hyphen and an h outside two vowels have distinct causes.

```jbogenbau
%rule recovering-vowels
  | $v:vowel → {last: $v'value}
  | recovering-vowels $v:vowel → {last: $v'value}
  | $a:recovering-vowels _<Hyphen> $b:vowel → {last: $b'value}
  | $c:recovering-vowels hyphen-same-vowels $d:vowel → {last: $d'value}
  | recovering-vowels [_<Hyphen>] h-not-between-vowels
    {[hyphen-misplaced] h-not-between-vowels} [hyphen-misplaced] $v:vowel
      → {last: $v'value}
%conditions
  $a'last ≠ $b'value,
  $c'last = $d'value

%rule recovering-vhowels
  recovering-vowels [{[_<Hyphen>] _<Letter H> [hyphen-misplaced] recovering-vowels}]

%rule recovering-particle-tail
  [{recovering-gap(_<Hyphen>) (sonorant | particle-sonorant-pair)
    recovering-gap(hyphen-misplaced) recovering-vhowels}]
    [recovering-gap(hyphen-misplaced) (sonorant | particle-sonorant-pair)]

%rule particle-sonorant-pair
  sonorant [_<Hyphen>] sonorant
%error "the particle pair " ++ $.source-text ++ " contains two sonorants"

%rule h-not-between-vowels
  _<Letter H>
%conditions
  ¬$.preceding-tokens.parse(… vowel [_<Hyphen>]) ∨ ¬$.following-tokens.parse([_<Hyphen>] vowel …)
%error "the h " ++ $.source-text ++ " needs vowels on both sides, except at a freeform onset"

%rule hyphen-same-vowels
  _<Hyphen>
%error "the hyphen " ++ $.source-text ++ " separates two copies of the same vowel"
```

The two consonants of a pair determine its diagnosis. A longer cluster can also exceed the word shape.

```jbogenbau
%rule faulty-pair
  (doubled-pair ≻ pair-voicing ≻ sibilant-pair)

%rule doubled-pair
  $x:consonant _<Hyphen> $y:consonant
%conditions
  $x'value = $y'value
%error "the pair " ++ $.source-text ++ " repeats a consonant across a hyphen"

%rule pair-voicing
  $x:consonant [_<Hyphen>] $y:consonant
%conditions
  $x'Voiced ∧ $y'Unvoiced ∨ $x'Unvoiced ∧ $y'Voiced
%error "the pair " ++ $.source-text ++ " mixes voiced and unvoiced consonants"

%rule sibilant-pair
  _<Letter Sibilant> [_<Hyphen>] _<Letter Sibilant>
%error "the pair " ++ $.source-text ++ " contains two sibilants"

%rule root-starts-with-medial-pair
  $x:consonant [_<Hyphen>] $y:consonant
%conditions
  $x'value ++ $y'value ∈ $MEDIAL-PAIRS
%error "a root cannot start with the medial pair " ++ $.source-text

%rule invalid-medial-pair
  $x:ns-consonant [_<Hyphen>] $y:consonant
%conditions
  $x'value ++ $y'value ∉ $PAIRS
%error "the pair " ++ $.source-text ++ " is neither medial nor a new word's initial pair"

%rule faulty-long-cluster
  quadruplet [{recovering-gap(_<Hyphen>) consonant}]

%rule quadruplet
  consonant [_<Hyphen>] consonant [_<Hyphen>] consonant [_<Hyphen>] consonant
%error "the cluster " ++ $.source-text ++ " contains four consecutive consonants"
```

A triplet needs a legal pair and a legal final shape. The order of these tests chooses the specific error.

```jbogenbau
%rule triplet-middle-m
  $x:consonant [_<Hyphen>] $y:_<Letter>="m" [_<Hyphen>] consonant
%conditions
  $x'value ++ $y'value ∈ $PAIRS
%error "the triplet " ++ $.source-text ++ " cannot have m in its middle"

%rule triplet-root-first-pair
  faulty-triplet-first-pair
%error "the root triplet " ++ $.source-text ++ " needs a medial or initial first pair"

%rule triplet-freeform-first-pair
  faulty-triplet-first-pair
%error "the freeform triplet " ++ $.source-text ++ " needs a medial or initial first pair"

%rule faulty-triplet-first-pair
  $x:ns-consonant [_<Hyphen>] $y:consonant [_<Hyphen>] consonant
%conditions
  $x'value ++ $y'value ∉ $PAIRS

%rule triplet-root-shape
  faulty-triplet-shape
%error "the root triplet " ++ $.source-text ++
       " needs a medial-initial shape or a permitted liquid ending"

%rule triplet-freeform-shape
  faulty-triplet-shape
%error "the freeform triplet " ++ $.source-text ++ " fits no permitted shape"

%rule faulty-triplet-shape
  $x:ns-consonant [_<Hyphen>] $y:consonant [_<Hyphen>] $z:consonant
%conditions
  $x'value ++ $y'value ∈ $PAIRS,
  $y'value ≠ "m",
  ¬($x'value ++ $y'value ∈ $MEDIAL-PAIRS ∧ $y'value ++ $z'value ∈ $INITIAL-PAIRS ∨
    $y'value ∉ $NOT-BEFORE-LIQUID ∧ $z'value ∈ $LIQUIDS)

%rule triplet-yz-sonorant-x
  sonorant [_<Hyphen>] $y:consonant [_<Hyphen>] $z:consonant
%conditions
  ¬$y.onward.parse(initial-pair-shape …),
  $y'Sonorant ∨ ¬$z'Sonorant
%error "the freeform triplet " ++ $.source-text ++
       " needs an initial or consonant-sonorant final pair"

%rule initial-pair-shape
  | (_<Letter Plosive> | _<Letter>="f" | _<Letter>="v") [_<Hyphen>] _<Letter Sibilant>
  | _<Letter Sibilant> [_<Hyphen>] _<Letter Other>
```

An incomplete compound reports at its own prefix. The empty er and spaced i trials inspect the next component in its physical context.

```jbogenbau
%rule stray-compound
  [hyphen-misplaced] open-compound run-end

%rule open-compound
  | $p:stray-prefix<E-PREFIX> (no-first | open-first | first-component (no-later | open-later))
      → {$p'Standalone? Spaced-E}
  | stray-prefix<EN-PREFIX>
      (no-first | open-first
        | first-component (no-later | open-later | Later<Word> (no-later | open-later)))
  | stray-prefix<ER-PREFIX>
      (no-er-first | open-first<¬Spaced-E>
        | first-component<¬Spaced-E> [{ErPart<Component>}] (no-er-later | open-later<¬Spaced-E>))

%rule no-first
  ε
%conditions
  ¬$.following-tokens.parse(sealed-first …)

%rule no-er-first
  ε
%conditions
  ¬$.following-tokens.parse(sealed-first<¬Spaced-E> …),
  ¬$.following-tokens.parse(er-closer …)

%rule no-later
  ε
%conditions
  ¬$.following-tokens.parse(sealed-later …)

%rule no-er-later
  ε
%conditions
  ¬$.following-tokens.parse((sealed-er-component | sealed-open-later<¬Spaced-E>) …),
  ¬$.following-tokens.parse(er-closer …)

%rule sealed-first
  | first-component
  | open-first
%erased

%rule sealed-later
  | Later<Word>
  | open-later
%erased

%rule sealed-er-component
  ErPart<Component>
%erased

%rule sealed-open-later
  open-later
%erased

%rule stray-prefix → {Stray-Prefix, image: $.source-text}
  | *spaced-i-prefix
  | *compound-empty
  | *incomplete-compound

%rule spaced-i-tail
  gap [_<Hyphen>] _<Letter>="i" prefix-gap-of("i") content

%rule spaced-i-prefix
  $p:compound-prefix
%conditions
  $p.following-tokens.parse(spaced-i-tail …)
%error "attach the nested prefix as ei, or write e e instead of e i"

%rule empty-compound-tail
  gap [_<Hyphen>] _<Letter>="e" [_<Hyphen>] run-end

%rule compound-empty
  $p:compound-prefix
%conditions
  ¬$p.following-tokens.parse(spaced-i-tail …),
  $p'ER-PREFIX,
  $p.following-tokens.parse(empty-compound-tail …)
%error "the er compound needs at least one component"

%rule incomplete-compound
  $p:compound-prefix
%conditions
  ¬$p.following-tokens.parse(spaced-i-tail …),
  ¬$p'ER-PREFIX ∨ ¬$p.following-tokens.parse(empty-compound-tail …)
%error "the compound is unfinished, or its prefix does not fit its components"

%extend-rule open-compound
  stray-prefix<ER-PREFIX> empty-er-closer

%rule empty-er-closer
  er-closer

%rule first-component
  | First<Word>
  | prefix-join ^compound

%rule open-first
  prefix-join ^open-compound

%rule open-later
  gap [hyphen-misplaced] ^open-compound
```

A spelling trial stops at the first impossible unit. A missing lexical closer requires physical end. Each closing bracket tests its own delimiter.

```jbogenbau
%rule spelling-fault
  | spelling-empty
  | spelling-faulty
  | unclosed-spelling-quote
%rule spelling-empty
  word-start strict-ce [hyphen-misplaced]
%conditions
  ¬$.following-tokens.parse(first-unit …)
%error "a spelling quote needs at least one unit"
%rule spelling-faulty
  word-start strict-ce units
%conditions
  ¬$.following-tokens.parse((later-unit | unit-join closing-cei | ⊣) …)
%error "the spelling quote holds text that is no unit"
%rule unclosed-spelling-quote
  word-start strict-ce units unit-join ⊣
%error "the spelling quote needs its closing cei"
%rule unclosed-foreign-quote
  quote-co [opening-gap] unclosed-quoted-text ⊣
%error "the foreign quote needs ] followed by its opening delimiter, if any"
%rule unclosed-quoted-text
  | *simple-payload
  | *named-payload
```

A refused closer or PA reports on the word that needs a caller. The failed slot keeps the six closer codes in source order.

```jbogenbau
%const $UNMATCHED-ERRORS
  #(·unmatched-fi ∪ ·unmatched-vei ∪ ·unmatched-be ∪ ·unmatched-pei ∪
    ·unmatched-bu ∪ ·unmatched-dai ∪ ·unmatched-resume)
%rule fault-body
  [initial-body] unmatched-tail
%rule fault-resume-head
  | unmatched-resume
  | resume-chain-empty
%rule fault-prefixed-si
  *select-empty
%rule fault-prefixed-zi
  *modified-empty
%rule fault-inner-predicate
  *arguments-without-chain
%rule fault-base-verb
  | select-empty
  | modified-empty
  | *fault-number
%rule unmatched-tail → {*$t!.flags.union}
  | (unmatched-resume | *resume-chain-empty) step-tail [ri-continuation] [$t:unmatched-tail]
  | $c:unmatched-closer [ri-continuation | inner-predicate] [$t:unmatched-tail]
      → {$c'DAI}

%rule unmatched-closer
  | unmatched-fi
  | unmatched-vei
  | unmatched-be
  | unmatched-pei
  | unmatched-bu
  | unmatched-dai

%rule ri-continuation
  {RI} inner-predicate
  | [{RI}] *chain-empty<RI>

%rule unmatched-fi
  annotated-fi
%error "fi has no open vi binding group"

%rule unmatched-vei
  VEI
%error "vei has no open vi binding group"

%rule unmatched-be
  BE
%error "be needs an arguments list or a borrowing group"

%rule unmatched-pei
  PEI
%error "pei has no open pe enumeration"

%rule unmatched-bu
  prefixed-bu
%error "bu needs an open pe enumeration"

%rule unmatched-dai
  DAI
%error "dai has no open da parenthetical"

%rule unmatched-resume
  resume-head annotated-verb
%error "pa needs an earlier verb with matching structure"

%rule resume-chain-empty
  resume-head
%conditions
  $.following-tokens.parse(missing-operand-boundary …)
%error "pa needs the verb whose bindings it resumes"

%rule select-empty
  prefixed-si
%conditions
  $.following-tokens.parse(missing-operand-boundary …)
%error "si needs a following verb"

%rule modified-empty
  prefixed-zi
%conditions
  $.following-tokens.parse(missing-operand-boundary …)
%error "zi needs a verb to modify"
```

A missing operand after VI points to the end of its suffixes.

```jbogenbau
%rule fault-bind-first
  [{annotated-bi}] [{free-prefix}] *bind-empty-vi $p:*recovery-suffixes
%conditions
  $p.following-tokens.parse(missing-operand-boundary …)
```

A missing operand after FI points to the end of its suffixes.

```jbogenbau
%rule fault-bind-next
  [{annotated-bi}] [{free-prefix}] *bind-empty-fi $p:*recovery-suffixes
%conditions
  $p.following-tokens.parse(missing-operand-boundary …)
```

A missing predicate can follow a sentence starter, a list separator or BI. These trials test the last suffix before assigning blame.

```jbogenbau
%rule fault-a-sentence
  [{free-prefix}] *chain-empty<A> [{free-suffix}]
%conditions
  $.following-tokens.parse(missing-operand-boundary …)
%rule fault-chain
  | [{erased-chain}] restart-chain *chain-empty<RI>
  | [{erased-chain}] *chain-empty<RI> [chain-inner]
%rule fault-o-sentence
  [{free-prefix}] *chain-empty<O> [{free-suffix}] definable
%conditions
  $.following-tokens.parse(missing-operand-boundary …)
%rule fault-enumeration
  [{free-prefix}] *chain-empty<PE> $p:*recovery-suffixes
    [{prefixed-bu chain | *empty-enumeration-item}] [+PEI]
%conditions
  $p.following-tokens.parse(missing-operand-boundary …)
%rule fault-separator-form
  | *arguments-without-chain [{prefixed-bu chain | *empty-enumeration-item}]
  | [arguments-list] {chain / prefixed-bu} *empty-enumeration-item
      [{prefixed-bu chain | *empty-enumeration-item}]
%rule fault-chain-inner
  [{free-prefix}] *chain-empty<BI> [{free-suffix}]
%conditions
  $.following-tokens.parse(missing-operand-boundary …)
%rule arguments-without-chain
  [{KI | GI | prefixed-ba}] *chain-empty<BE>

%rule empty-enumeration-item
  [{free-prefix}] *chain-empty<BU>

%rule recovery-suffixes
  [{free-suffix}]

%rule missing-operand-boundary
  | starter-head
  | PO
  | RA
  | bind-start
  | cai-head
  | prefixed-cai
  | ⊣

%rule bind-start
  [{annotated-bi}] [{free-prefix}] (VI | FI)

%const $CHAIN-EMPTY-MESSAGE "a chain needs at least one non-erased verb"

%rule chain-empty
  A | BI | PE | O
%error $CHAIN-EMPTY-MESSAGE

%extend-rule chain-empty
  BE | RI | BU
%conditions
  $.following-tokens.parse(missing-operand-boundary …)
%error $CHAIN-EMPTY-MESSAGE

%extend-rule chain-empty
  RI
%conditions
  ¬$.preceded-by(chain-inner),
  ¬$.following-tokens.parse(missing-operand-boundary …)
%error $CHAIN-EMPTY-MESSAGE

%rule bind-empty-vi
  VI
%error "vi needs a following chain"

%rule bind-empty-fi
  FI
%error "fi needs a following chain"
```

A definition needs a definable target. A note needs content and a written DAI. A failed restart still needs a written starter.

```jbogenbau
%extend-rule fault-o-sentence
  [{free-prefix}] *not-definable-o $p:*recovery-suffixes [inner-predicate]
%conditions
  ¬$p.following-tokens.parse(definable …)

%rule fault-ni-sentence
  [{free-prefix}] *not-definable-ni [inner-predicate]

%rule not-definable-o
  O
%error "o needs a root, compound, freeform, or gi variable as its target"

%rule not-definable-ni
  NI
%conditions
  ¬$.following-tokens.parse(definable …)
%error "ni needs a root, compound, freeform, or gi variable as its target"
%rule fault-parenthetical
  | unclosed-parenthetical
  | empty-parenthetical
%rule unclosed-parenthetical
  clean-da [{_}] ⊣
%conditions
  ¬$.onward.parse(parenthetical …).error-free
%error "the parenthetical needs its closing dai"
%rule empty-parenthetical
  clean-da clean-dai
%error "a parenthetical cannot be empty"
%rule erasure-needs-starter
  $s:a-sentence
%conditions
  ¬$s.onward.parse((starter-head | PO | cai-head | prefixed-cai) …)
%error "after ra, write a sentence starter: a, o, or ni"
```

A number trial distinguishes a missing digit from parts in the wrong order. The JI test retains its actual preceding word.

```jbogenbau
%rule fault-number
  | *number-end-alone
  | *empty-base-number
  | *empty-repeat-number
  | *empty-magnitude-number
  | *number-repeat-without-fraction
  | *number-without-digits
  | *number-part-order

%rule number-part
  | loose-base
  | loose-digits
  | loose-fraction
  | JA loose-digits
  | JE loose-digits

%rule loose-base
  TI JU

%rule loose-digits
  {TI}
%conditions
  ¬$.following-tokens.parse(TI …) ∨ $.following-tokens.parse(loose-base …)

%rule loose-fraction
  JO [$d:loose-digits]
%conditions
  $d ∨ ¬$.following-tokens.parse(TI …) ∨ $.following-tokens.parse(loose-base …)

%rule number-end-alone
  JI
%conditions
  $.preceding-tokens.parse(… JI) ∨ ¬$.preceded-by(number)
%error "ji needs a preceding number part"

%rule empty-base-number
  *number-empty-base [JI]

%rule number-empty-base
  JU
%error "ju needs a preceding ti digit for its base"

%rule number-recovery-prefix
  [loose-base] [loose-digits] [loose-fraction [JA loose-digits]] [JE loose-digits]

%rule empty-repeat-number
  *number-recovery-prefix *number-empty-repeat [JI]

%rule empty-magnitude-number
  *number-recovery-prefix *number-empty-magnitude [JI]

%rule number-empty-repeat
  JA
%conditions
  ¬$.following-tokens.parse(TI …)
%error "ja starts a repeated part and needs at least one ti digit"

%rule number-empty-magnitude
  JE
%conditions
  ¬$.following-tokens.parse(TI …)
%error "je starts a magnitude and needs at least one ti digit"

%rule number-repeat-without-fraction
  [TI JU] [digits] JA digits [JE digits] [JI]
%error "repeating digits need a fractional part introduced by jo"

%rule number-without-digits
  | JO [$j:JI]
  | TI JU [JO] [$j:JI]
%conditions
  $j ∨ ¬$.following-tokens.parse((TI | JI | JO | JA | JE) …)
%error "a number needs integer digits, fractional digits, or a magnitude"

%rule number-part-order
  {number-part} [JI]
%conditions
  ¬$.parse([TI JU] [digits] [JO [digits]] [JA digits] [JE digits] [JI])
%error "number parts need base, integer, fraction, repeat, then magnitude, without duplicates"
```

## Differences from the staged grammar

Each diagnosis runs at a failed ordinary slot. A diagnostic reading supplies the reason for failure and cannot advance syntax.
