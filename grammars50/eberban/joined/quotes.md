# Lexical quotes

A spelling quote reads syllables up to its first complete cei. A consonant inside a longer word cannot start the closer.

```jbogenbau
%rule spelling-form
  word-start $s:strict-ce $u:units unit-join $e:closing-cei
      → {
          Word,
          Particle,
          CE,
          Quote,
          value: $s'value ++ " " ++ $u'value ++ " " ++ $e'value,
          image: $.source-text
        }
%conditions
  $.onward.parse(Plain<CE> …)
%diagnose spelling-fault

%rule units
  first-unit [{later-unit}]

%rule first-unit
  | [hyphen-misplaced] ^attached-unit
  | spelling-gap ^unit

%rule later-unit → {value: " " ++ $u'value}
  | [_<Hyphen>] $u:consonant-unit
  | spelling-gap $u:unit

%rule unit-join
  [hyphen-misplaced]
  | spelling-gap

%rule spelling-gap
  [hyphen-misplaced] gap [hyphen-misplaced]

%rule unit
  | consonant-unit
  | vowel-unit

%rule attached-unit
  $u:consonant-unit
%conditions
  ¬$u.first-token.flags'Sonorant

%rule consonant-unit
  $u:unit-letters
%conditions
  ¬$u.onward.parse(complete-cei …)

%rule vowel-unit
  vhowels

%rule unit-letters
  (initial-pair | consonant) [hyphen-misplaced] vhowels

%rule complete-cei
  word-start strict-cei [_<Hyphen>] particle-close

%rule closing-cei
  word-start strict-cei [hyphen-misplaced] particle-close

%rule word-start
  ε
%conditions
  ¬$.preceding-tokens.parse(… ns-consonant [_<Hyphen>])

%rule strict-family(@Vowel, @Except)
  ns-consonant="c" [hyphen-misplaced] $v:vhowels
%conditions
  $v.parse(vowel=@Vowel …),
  $v'value ≠ @Except

%rule strict-marker(@Vowels)
  ns-consonant="c" [hyphen-misplaced] $v:vhowels
%conditions
  $v'value = @Vowels

%rule strict-open-family(@Vowel)
  ns-consonant="c" [hyphen-misplaced] $v:vhowels
%conditions
  $v.parse(vowel=@Vowel …)

%rule strict-ce = strict-family("e", "ei")

%rule strict-cei = strict-marker("ei")

%rule strict-co = strict-family("o", "oi")

%rule strict-ci = strict-open-family("i")
```

<details><summary>Railroad diagrams of the 21 rules from <code>spelling-form</code> to <code>strict-ci</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/spelling-form.svg" alt="Railroad diagram of the rule spelling-form"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/units.svg" alt="Railroad diagram of the rule units"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/first-unit.svg" alt="Railroad diagram of the rule first-unit"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/later-unit.svg" alt="Railroad diagram of the rule later-unit"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/unit-join.svg" alt="Railroad diagram of the rule unit-join"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/spelling-gap.svg" alt="Railroad diagram of the rule spelling-gap"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/unit.svg" alt="Railroad diagram of the rule unit"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/attached-unit.svg" alt="Railroad diagram of the rule attached-unit"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/consonant-unit.svg" alt="Railroad diagram of the rule consonant-unit"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/vowel-unit.svg" alt="Railroad diagram of the rule vowel-unit"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/unit-letters.svg" alt="Railroad diagram of the rule unit-letters"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/complete-cei.svg" alt="Railroad diagram of the rule complete-cei"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/closing-cei.svg" alt="Railroad diagram of the rule closing-cei"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/word-start.svg" alt="Railroad diagram of the rule word-start"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/strict-family.svg" alt="Railroad diagram of the rule strict-family"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/strict-marker.svg" alt="Railroad diagram of the rule strict-marker"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/strict-open-family.svg" alt="Railroad diagram of the rule strict-open-family"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/strict-ce.svg" alt="Railroad diagram of the rule strict-ce"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/strict-cei.svg" alt="Railroad diagram of the rule strict-cei"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/strict-co.svg" alt="Railroad diagram of the rule strict-co"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/strict-ci.svg" alt="Railroad diagram of the rule strict-ci"></p>
</details>

A foreign quote reserves its opening bracket. Both foreign readers use the same payload rules. A named payload stops before the first closing bracket followed by its opening delimiter.

```jbogenbau
%rule foreign-form
  $q:quote-co [opening-gap] $t:lex-quoted-text
      → {Word, Particle, CO, Quote, value: $q'value ++ " " ++ $t'value, image: $.source-text}
%diagnose unclosed-foreign-quote

%rule quote-co
  word-start strict-co [hyphen-misplaced] particle-close
%conditions
  $.onward.parse(Plain<CO> …)

%rule opening-gap
  {space-unit | space-close | hesitation}

%rule lex-quoted-text
  | simple-text
  | delimited-text

%rule simple-text
  *simple-payload *foreign-close

%rule simple-payload
  _<Open> [{quote-char}]

%rule delimited-text
  $p:*named-payload *foreign-close $e:native-delimiter
%conditions
  $e'value = $p'delimiter

%rule named-payload
  $d:native-delimiter _<Open> [{quote-char | $c:shaped-close | $k:_<Close>}]
      → {delimiter: $d'value, value: $.children!'value.join(), image: $.children!'image.join()}
%conditions
  $c.all('delimiter ≠ $d'value),
  $k.all(¬.following-tokens.parse(delimiter-shape …))

%rule foreign-close
  _<Close>

%rule quote-char
  _<¬Close> → {value: $.source-text}

%rule shaped-close
  _<Close> $w:delimiter-shape → {value: $.source-text, delimiter: $w'value}
```

<details><summary>Railroad diagrams of the 11 rules from <code>foreign-form</code> to <code>shaped-close</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/foreign-form.svg" alt="Railroad diagram of the rule foreign-form"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/quote-co.svg" alt="Railroad diagram of the rule quote-co"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/opening-gap.svg" alt="Railroad diagram of the rule opening-gap"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/lex-quoted-text.svg" alt="Railroad diagram of the rule lex-quoted-text"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/simple-text.svg" alt="Railroad diagram of the rule simple-text"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/simple-payload.svg" alt="Railroad diagram of the rule simple-payload"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/delimited-text.svg" alt="Railroad diagram of the rule delimited-text"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/named-payload.svg" alt="Railroad diagram of the rule named-payload"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/foreign-close.svg" alt="Railroad diagram of the rule foreign-close"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/quote-char.svg" alt="Railroad diagram of the rule quote-char"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/shaped-close.svg" alt="Railroad diagram of the rule shaped-close"></p>
</details>

A native delimiter must end at a word boundary. A digit keeps its source image when it serves as a delimiter.

```jbogenbau
%rule native-delimiter
  | [hyphen-misplaced] native-root
  | [hyphen-misplaced] native-particle
  | digit-form digit-math

%rule delimiter-shape
  *native-delimiter
%suppress-warnings hyphen-misplaced, math-symbol

%rule native-root
  root-form [hyphen-misplaced] vowel-end word-boundary

%rule native-particle
  particle-shape [hyphen-misplaced] particle-close
%conditions
  ¬$.onward.parse(native-root …)

%rule particle-shape
  | ns-consonant [hyphen-misplaced] vhowels
  | _<Letter>="n" [hyphen-misplaced] vhowels particle-tail
  | $v:vhowels particle-tail
%conditions
  $v.parse((vowel="a" | vowel="o") …)

%rule digit-form
  [$l:hyphen-misplaced] _<Digit> [$t:hyphen-misplaced]
%conditions
  $l.all(¬.preceding-tokens.parse(… _<Hyphen>)),
  $t.all(¬.following-tokens.parse(_<Hyphen> …))

%rule particle-close
  particle-end vowel-end word-boundary

%rule particle-end
  ε
%conditions
  ¬$.following-tokens.parse(medial-pair …)

%rule word-boundary
  ε
%conditions
  $.following-tokens.parse((⊣ | ns-consonant | _<Digit> | _<Space> | _<Open> | _<Close>) …)
```

<details><summary>Railroad diagrams of the 9 rules from <code>native-delimiter</code> to <code>word-boundary</code></summary>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/native-delimiter.svg" alt="Railroad diagram of the rule native-delimiter"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/delimiter-shape.svg" alt="Railroad diagram of the rule delimiter-shape"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/native-root.svg" alt="Railroad diagram of the rule native-root"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/native-particle.svg" alt="Railroad diagram of the rule native-particle"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/particle-shape.svg" alt="Railroad diagram of the rule particle-shape"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/digit-form.svg" alt="Railroad diagram of the rule digit-form"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/particle-close.svg" alt="Railroad diagram of the rule particle-close"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/particle-end.svg" alt="Railroad diagram of the rule particle-end"></p>
<p><img src="../../../docs/diagrams/50/eberban/joined/quotes/word-boundary.svg" alt="Railroad diagram of the rule word-boundary"></p>
</details>

## Differences from the staged grammar

The foreign and spelling families own their payloads. A caller that requests an ordinary operand reads the opener as a particle.
