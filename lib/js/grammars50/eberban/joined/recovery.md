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

<details><summary>Railroad diagrams of the 62 rules from <code>component-fault</code> to <code>trial-component-particle</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/component-fault.svg" alt="Railroad diagram of the rule component-fault"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/word-fault.svg" alt="Railroad diagram of the rule word-fault"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-word-shape.svg" alt="Railroad diagram of the rule fault-word-shape"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-first-word.svg" alt="Railroad diagram of the rule fault-first-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-consonant-word.svg" alt="Railroad diagram of the rule fault-consonant-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/junk-run.svg" alt="Railroad diagram of the rule junk-run"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-particle-cv.svg" alt="Railroad diagram of the rule trial-particle-cv"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-particle-cv-except.svg" alt="Railroad diagram of the rule trial-particle-cv-except"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-particle-cvv.svg" alt="Railroad diagram of the rule trial-particle-cvv"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-particle-cvv-except.svg" alt="Railroad diagram of the rule trial-particle-cvv-except"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-particle-exact.svg" alt="Railroad diagram of the rule trial-particle-exact"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-mi-particle.svg" alt="Railroad diagram of the rule trial-mi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-fi-particle.svg" alt="Railroad diagram of the rule trial-fi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-vi-particle.svg" alt="Railroad diagram of the rule trial-vi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-vei-particle.svg" alt="Railroad diagram of the rule trial-vei-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ti-particle.svg" alt="Railroad diagram of the rule trial-ti-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-si-particle.svg" alt="Railroad diagram of the rule trial-si-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-zi-particle.svg" alt="Railroad diagram of the rule trial-zi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ki-particle.svg" alt="Railroad diagram of the rule trial-ki-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-gi-particle.svg" alt="Railroad diagram of the rule trial-gi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-pi-particle.svg" alt="Railroad diagram of the rule trial-pi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-pe-particle.svg" alt="Railroad diagram of the rule trial-pe-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-pei-particle.svg" alt="Railroad diagram of the rule trial-pei-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-pa-particle.svg" alt="Railroad diagram of the rule trial-pa-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-po-particle.svg" alt="Railroad diagram of the rule trial-po-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-pu-particle.svg" alt="Railroad diagram of the rule trial-pu-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-bi-particle.svg" alt="Railroad diagram of the rule trial-bi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-be-particle.svg" alt="Railroad diagram of the rule trial-be-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ba-particle.svg" alt="Railroad diagram of the rule trial-ba-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-bo-particle.svg" alt="Railroad diagram of the rule trial-bo-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-bu-particle.svg" alt="Railroad diagram of the rule trial-bu-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-di-particle.svg" alt="Railroad diagram of the rule trial-di-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-de-particle.svg" alt="Railroad diagram of the rule trial-de-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-da-particle.svg" alt="Railroad diagram of the rule trial-da-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-dai-particle.svg" alt="Railroad diagram of the rule trial-dai-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-do-particle.svg" alt="Railroad diagram of the rule trial-do-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-du-particle.svg" alt="Railroad diagram of the rule trial-du-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ci-particle.svg" alt="Railroad diagram of the rule trial-ci-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ce-particle.svg" alt="Railroad diagram of the rule trial-ce-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-cei-particle.svg" alt="Railroad diagram of the rule trial-cei-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ca-particle.svg" alt="Railroad diagram of the rule trial-ca-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-cai-particle.svg" alt="Railroad diagram of the rule trial-cai-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-co-particle.svg" alt="Railroad diagram of the rule trial-co-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-coi-particle.svg" alt="Railroad diagram of the rule trial-coi-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-cu-particle.svg" alt="Railroad diagram of the rule trial-cu-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ji-particle.svg" alt="Railroad diagram of the rule trial-ji-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-je-particle.svg" alt="Railroad diagram of the rule trial-je-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ja-particle.svg" alt="Railroad diagram of the rule trial-ja-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-jo-particle.svg" alt="Railroad diagram of the rule trial-jo-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ju-particle.svg" alt="Railroad diagram of the rule trial-ju-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ni-particle.svg" alt="Railroad diagram of the rule trial-ni-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-a-particle.svg" alt="Railroad diagram of the rule trial-a-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-o-particle.svg" alt="Railroad diagram of the rule trial-o-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-consonant-particle.svg" alt="Railroad diagram of the rule trial-consonant-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-vowel-particle.svg" alt="Railroad diagram of the rule trial-vowel-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-ni-word.svg" alt="Railroad diagram of the rule trial-ni-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-vowel-particle-word.svg" alt="Railroad diagram of the rule trial-vowel-particle-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-root-word.svg" alt="Railroad diagram of the rule trial-root-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-prefix-content-word.svg" alt="Railroad diagram of the rule trial-prefix-content-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-borrowing.svg" alt="Railroad diagram of the rule trial-borrowing"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-freeform-variable.svg" alt="Railroad diagram of the rule trial-freeform-variable"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/trial-component-particle.svg" alt="Railroad diagram of the rule trial-component-particle"></p>
</details>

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

<details><summary>Railroad diagrams of the 9 rules from <code>h-before-word</code> to <code>recovering-final-sonorant</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/h-before-word.svg" alt="Railroad diagram of the rule h-before-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/h-after-word.svg" alt="Railroad diagram of the rule h-after-word"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-gap.svg" alt="Railroad diagram of the rule recovering-gap"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-initial-pair.svg" alt="Railroad diagram of the rule recovering-initial-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-medial-pair.svg" alt="Railroad diagram of the rule recovering-medial-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-sonorant-pair.svg" alt="Railroad diagram of the rule recovering-sonorant-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-root-triplet.svg" alt="Railroad diagram of the rule recovering-root-triplet"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-freeform-triplet.svg" alt="Railroad diagram of the rule recovering-freeform-triplet"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-final-sonorant.svg" alt="Railroad diagram of the rule recovering-final-sonorant"></p>
</details>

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

<details><summary>Railroad diagrams of the 13 rules from <code>recovering-root</code> to <code>faulty-root-triplet</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-root.svg" alt="Railroad diagram of the rule recovering-root"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-root.2.svg" alt="Railroad diagram of the rule recovering-root"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/bare-root-piece.svg" alt="Railroad diagram of the rule bare-root-piece"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/bare-root-piece.2.svg" alt="Railroad diagram of the rule bare-root-piece"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/bare-root-end.svg" alt="Railroad diagram of the rule bare-root-end"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-root-onset.svg" alt="Railroad diagram of the rule recovering-root-onset"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/faulty-root-onset.svg" alt="Railroad diagram of the rule faulty-root-onset"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/faulty-onset-cluster.svg" alt="Railroad diagram of the rule faulty-onset-cluster"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-root-middle.svg" alt="Railroad diagram of the rule recovering-root-middle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/word-cluster.svg" alt="Railroad diagram of the rule word-cluster"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/sealed-word-cluster.svg" alt="Railroad diagram of the rule sealed-word-cluster"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/inner-faulty-cluster.svg" alt="Railroad diagram of the rule inner-faulty-cluster"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/inner-long-cluster.svg" alt="Railroad diagram of the rule inner-long-cluster"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/middle-gap.svg" alt="Railroad diagram of the rule middle-gap"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/faulty-root-triplet.svg" alt="Railroad diagram of the rule faulty-root-triplet"></p>
</details>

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

<details><summary>Railroad diagrams of the 8 rules from <code>recovering-content</code> to <code>freeform-multi-consonant-ending</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-content.svg" alt="Railroad diagram of the rule recovering-content"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-content-onset.svg" alt="Railroad diagram of the rule recovering-content-onset"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-content-middle.svg" alt="Railroad diagram of the rule recovering-content-middle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-split-cluster.svg" alt="Railroad diagram of the rule recovering-split-cluster"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/faulty-freeform-triplet.svg" alt="Railroad diagram of the rule faulty-freeform-triplet"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/freeform-ending-boundary.svg" alt="Railroad diagram of the rule freeform-ending-boundary"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/faulty-ending.svg" alt="Railroad diagram of the rule faulty-ending"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/freeform-multi-consonant-ending.svg" alt="Railroad diagram of the rule freeform-multi-consonant-ending"></p>
</details>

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

<details><summary>Railroad diagrams of the 6 rules from <code>recovering-vowels</code> to <code>hyphen-same-vowels</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-vowels.svg" alt="Railroad diagram of the rule recovering-vowels"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-vhowels.svg" alt="Railroad diagram of the rule recovering-vhowels"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovering-particle-tail.svg" alt="Railroad diagram of the rule recovering-particle-tail"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/particle-sonorant-pair.svg" alt="Railroad diagram of the rule particle-sonorant-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/h-not-between-vowels.svg" alt="Railroad diagram of the rule h-not-between-vowels"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/hyphen-same-vowels.svg" alt="Railroad diagram of the rule hyphen-same-vowels"></p>
</details>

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

<details><summary>Railroad diagrams of the 8 rules from <code>faulty-pair</code> to <code>quadruplet</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/faulty-pair.svg" alt="Railroad diagram of the rule faulty-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/doubled-pair.svg" alt="Railroad diagram of the rule doubled-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/pair-voicing.svg" alt="Railroad diagram of the rule pair-voicing"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/sibilant-pair.svg" alt="Railroad diagram of the rule sibilant-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/root-starts-with-medial-pair.svg" alt="Railroad diagram of the rule root-starts-with-medial-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/invalid-medial-pair.svg" alt="Railroad diagram of the rule invalid-medial-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/faulty-long-cluster.svg" alt="Railroad diagram of the rule faulty-long-cluster"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/quadruplet.svg" alt="Railroad diagram of the rule quadruplet"></p>
</details>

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

<details><summary>Railroad diagrams of the 9 rules from <code>triplet-middle-m</code> to <code>initial-pair-shape</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/triplet-middle-m.svg" alt="Railroad diagram of the rule triplet-middle-m"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/triplet-root-first-pair.svg" alt="Railroad diagram of the rule triplet-root-first-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/triplet-freeform-first-pair.svg" alt="Railroad diagram of the rule triplet-freeform-first-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/faulty-triplet-first-pair.svg" alt="Railroad diagram of the rule faulty-triplet-first-pair"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/triplet-root-shape.svg" alt="Railroad diagram of the rule triplet-root-shape"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/triplet-freeform-shape.svg" alt="Railroad diagram of the rule triplet-freeform-shape"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/faulty-triplet-shape.svg" alt="Railroad diagram of the rule faulty-triplet-shape"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/triplet-yz-sonorant-x.svg" alt="Railroad diagram of the rule triplet-yz-sonorant-x"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/initial-pair-shape.svg" alt="Railroad diagram of the rule initial-pair-shape"></p>
</details>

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

<details><summary>Railroad diagrams of the 20 rules from <code>stray-compound</code> to <code>open-later</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/stray-compound.svg" alt="Railroad diagram of the rule stray-compound"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/open-compound.svg" alt="Railroad diagram of the rule open-compound"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/no-first.svg" alt="Railroad diagram of the rule no-first"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/no-er-first.svg" alt="Railroad diagram of the rule no-er-first"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/no-later.svg" alt="Railroad diagram of the rule no-later"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/no-er-later.svg" alt="Railroad diagram of the rule no-er-later"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/sealed-first.svg" alt="Railroad diagram of the rule sealed-first"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/sealed-later.svg" alt="Railroad diagram of the rule sealed-later"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/sealed-er-component.svg" alt="Railroad diagram of the rule sealed-er-component"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/sealed-open-later.svg" alt="Railroad diagram of the rule sealed-open-later"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/stray-prefix.svg" alt="Railroad diagram of the rule stray-prefix"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/spaced-i-tail.svg" alt="Railroad diagram of the rule spaced-i-tail"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/spaced-i-prefix.svg" alt="Railroad diagram of the rule spaced-i-prefix"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/empty-compound-tail.svg" alt="Railroad diagram of the rule empty-compound-tail"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/compound-empty.svg" alt="Railroad diagram of the rule compound-empty"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/incomplete-compound.svg" alt="Railroad diagram of the rule incomplete-compound"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/open-compound.2.svg" alt="Railroad diagram of the rule open-compound"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/empty-er-closer.svg" alt="Railroad diagram of the rule empty-er-closer"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/first-component.svg" alt="Railroad diagram of the rule first-component"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/open-first.svg" alt="Railroad diagram of the rule open-first"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/open-later.svg" alt="Railroad diagram of the rule open-later"></p>
</details>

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

<details><summary>Railroad diagrams of the 6 rules from <code>spelling-fault</code> to <code>unclosed-quoted-text</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/spelling-fault.svg" alt="Railroad diagram of the rule spelling-fault"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/spelling-empty.svg" alt="Railroad diagram of the rule spelling-empty"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/spelling-faulty.svg" alt="Railroad diagram of the rule spelling-faulty"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unclosed-spelling-quote.svg" alt="Railroad diagram of the rule unclosed-spelling-quote"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unclosed-foreign-quote.svg" alt="Railroad diagram of the rule unclosed-foreign-quote"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unclosed-quoted-text.svg" alt="Railroad diagram of the rule unclosed-quoted-text"></p>
</details>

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

<details><summary>Railroad diagrams of the 19 rules from <code>fault-body</code> to <code>modified-empty</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-body.svg" alt="Railroad diagram of the rule fault-body"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-resume-head.svg" alt="Railroad diagram of the rule fault-resume-head"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-prefixed-si.svg" alt="Railroad diagram of the rule fault-prefixed-si"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-prefixed-zi.svg" alt="Railroad diagram of the rule fault-prefixed-zi"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-inner-predicate.svg" alt="Railroad diagram of the rule fault-inner-predicate"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-base-verb.svg" alt="Railroad diagram of the rule fault-base-verb"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unmatched-tail.svg" alt="Railroad diagram of the rule unmatched-tail"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unmatched-closer.svg" alt="Railroad diagram of the rule unmatched-closer"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/ri-continuation.svg" alt="Railroad diagram of the rule ri-continuation"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unmatched-fi.svg" alt="Railroad diagram of the rule unmatched-fi"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unmatched-vei.svg" alt="Railroad diagram of the rule unmatched-vei"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unmatched-be.svg" alt="Railroad diagram of the rule unmatched-be"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unmatched-pei.svg" alt="Railroad diagram of the rule unmatched-pei"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unmatched-bu.svg" alt="Railroad diagram of the rule unmatched-bu"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unmatched-dai.svg" alt="Railroad diagram of the rule unmatched-dai"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unmatched-resume.svg" alt="Railroad diagram of the rule unmatched-resume"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/resume-chain-empty.svg" alt="Railroad diagram of the rule resume-chain-empty"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/select-empty.svg" alt="Railroad diagram of the rule select-empty"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/modified-empty.svg" alt="Railroad diagram of the rule modified-empty"></p>
</details>

A missing operand after VI points to the end of its suffixes.

```jbogenbau
%rule fault-bind-first
  [{annotated-bi}] [{free-prefix}] *bind-empty-vi $p:*recovery-suffixes
%conditions
  $p.following-tokens.parse(missing-operand-boundary …)
```

<details><summary>Railroad diagram of <code>fault-bind-first</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-bind-first.svg" alt="Railroad diagram of the rule fault-bind-first"></p>
</details>

A missing operand after FI points to the end of its suffixes.

```jbogenbau
%rule fault-bind-next
  [{annotated-bi}] [{free-prefix}] *bind-empty-fi $p:*recovery-suffixes
%conditions
  $p.following-tokens.parse(missing-operand-boundary …)
```

<details><summary>Railroad diagram of <code>fault-bind-next</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-bind-next.svg" alt="Railroad diagram of the rule fault-bind-next"></p>
</details>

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

<details><summary>Railroad diagrams of the 14 rules from <code>fault-a-sentence</code> to <code>bind-empty-fi</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-a-sentence.svg" alt="Railroad diagram of the rule fault-a-sentence"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-chain.svg" alt="Railroad diagram of the rule fault-chain"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-o-sentence.svg" alt="Railroad diagram of the rule fault-o-sentence"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-enumeration.svg" alt="Railroad diagram of the rule fault-enumeration"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-separator-form.svg" alt="Railroad diagram of the rule fault-separator-form"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-chain-inner.svg" alt="Railroad diagram of the rule fault-chain-inner"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/arguments-without-chain.svg" alt="Railroad diagram of the rule arguments-without-chain"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/empty-enumeration-item.svg" alt="Railroad diagram of the rule empty-enumeration-item"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/recovery-suffixes.svg" alt="Railroad diagram of the rule recovery-suffixes"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/missing-operand-boundary.svg" alt="Railroad diagram of the rule missing-operand-boundary"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/bind-start.svg" alt="Railroad diagram of the rule bind-start"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/chain-empty.svg" alt="Railroad diagram of the rule chain-empty"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/chain-empty.2.svg" alt="Railroad diagram of the rule chain-empty"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/chain-empty.3.svg" alt="Railroad diagram of the rule chain-empty"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/bind-empty-vi.svg" alt="Railroad diagram of the rule bind-empty-vi"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/bind-empty-fi.svg" alt="Railroad diagram of the rule bind-empty-fi"></p>
</details>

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

<details><summary>Railroad diagrams of the 8 rules from <code>fault-o-sentence</code> to <code>erasure-needs-starter</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-o-sentence.2.svg" alt="Railroad diagram of the rule fault-o-sentence"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-ni-sentence.svg" alt="Railroad diagram of the rule fault-ni-sentence"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/not-definable-o.svg" alt="Railroad diagram of the rule not-definable-o"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/not-definable-ni.svg" alt="Railroad diagram of the rule not-definable-ni"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-parenthetical.svg" alt="Railroad diagram of the rule fault-parenthetical"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/unclosed-parenthetical.svg" alt="Railroad diagram of the rule unclosed-parenthetical"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/empty-parenthetical.svg" alt="Railroad diagram of the rule empty-parenthetical"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/erasure-needs-starter.svg" alt="Railroad diagram of the rule erasure-needs-starter"></p>
</details>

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

<details><summary>Railroad diagrams of the 16 rules from <code>fault-number</code> to <code>number-part-order</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/fault-number.svg" alt="Railroad diagram of the rule fault-number"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/number-part.svg" alt="Railroad diagram of the rule number-part"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/loose-base.svg" alt="Railroad diagram of the rule loose-base"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/loose-digits.svg" alt="Railroad diagram of the rule loose-digits"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/loose-fraction.svg" alt="Railroad diagram of the rule loose-fraction"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/number-end-alone.svg" alt="Railroad diagram of the rule number-end-alone"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/empty-base-number.svg" alt="Railroad diagram of the rule empty-base-number"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/number-empty-base.svg" alt="Railroad diagram of the rule number-empty-base"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/number-recovery-prefix.svg" alt="Railroad diagram of the rule number-recovery-prefix"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/empty-repeat-number.svg" alt="Railroad diagram of the rule empty-repeat-number"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/empty-magnitude-number.svg" alt="Railroad diagram of the rule empty-magnitude-number"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/number-empty-repeat.svg" alt="Railroad diagram of the rule number-empty-repeat"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/number-empty-magnitude.svg" alt="Railroad diagram of the rule number-empty-magnitude"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/number-repeat-without-fraction.svg" alt="Railroad diagram of the rule number-repeat-without-fraction"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/number-without-digits.svg" alt="Railroad diagram of the rule number-without-digits"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/recovery/number-part-order.svg" alt="Railroad diagram of the rule number-part-order"></p>
</details>

## Differences from the staged grammar

Each diagnosis runs at a failed ordinary slot. A diagnostic reading supplies the reason for failure and cannot advance syntax.
