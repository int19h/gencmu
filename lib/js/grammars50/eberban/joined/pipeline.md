# Joined Eberban

The letters stage groups repeated letters and preserves their source positions. The text stage selects each word where the grammar asks for it.

```jbogenbau
%features hyphen-misplaced prefix-i-not-after-e math-symbol compound-size non-eberban-letter
  multi-sentence-cai-elided contained-gibberish ri-metadata

%stage letters
```

- [Letters](letters.md)
  ```jbogenbau
  %include "letters.md"
  ```

```jbogenbau
%stage text
```

- [Words](words.md)
  ```jbogenbau
  %include "words.md"
  ```
- [Quotes](quotes.md)
  ```jbogenbau
  %include "quotes.md"
  ```
- [Syntax](syntax.md)
  ```jbogenbau
  %include "syntax.md"
  ```
- [Recovery](recovery.md)
  ```jbogenbau
  %include "recovery.md"
  ```

Among readings with equal error counts, a specific diagnosis takes precedence over an unmatched closer or resumption. A closing word can fall as late as the text permits. A resumption attaches to the deepest matching verb.

```jbogenbau
%ambiguity-resolution
  fewest $UNMATCHED-ERRORS, late #(·_<_Elided> ∖ ·A), leftmost-longest #·step
```

## Differences from the staged grammar

One text stage reads words, quotes and sentences together. The sentence that reaches an eraser determines what it erases.
