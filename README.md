# fractionbase.js: Exact Fraction Arithmetic for JavaScript

`fractionbase.js` does exact arithmetic with fractions (rational numbers). A fraction has an integer numerator *n* and denominator *d*, written `(n:d)`. Results are never rounded: the numerator and denominator are JavaScript Numbers while they fit in a safe integer, and BigInts when they don't.

Version 01.04 (November 2026). A single file, with no dependencies. It runs in the browser and in Node.js.

## Features

- Exact `+`, `−`, `×`, `÷` and integer powers. When a Number result would not be exact, the operation is redone in BigInt.
- Fractions are always reduced to lowest terms with a positive denominator, so `2/4` and `1/2` are equal.
- IEEE 754 special values: `(1:0)` is +Infinity, `(-1:0)` is −Infinity, `(0:0)` is NaN. `x/0`, `0/0`, `Infinity − Infinity` and the rest behave as they do for Numbers.
- Exact decimal output with any number of digits: `toFixed()`, `toPrecision()`, `toExponential()`.
- Correctly rounded conversion to a double with `toNumber()`, also for large BigInt fractions.
- Integer parts: `floor`, `ceil`, `round`, `trunc`, `whole()` and `fractionalPart()`.
- Continued fractions, convergents, and the best rational approximation with a bounded denominator.
- A parser for `"3:4"`, `"-6/8"`, `"0.125"`, `"1.5e-3"`, and hexadecimal, octal, binary and BigInt literals.
- Functions and methods return new fractions and never change their arguments. The shared constants are frozen.

## Installation

In a web page:

```html
<script src="fractionbase.js"></script>
```

This defines the globals `Fraction` and `parseFraction`.

In Node.js:

```js
const { Fraction, parseFraction } = require("./fractionbase.js");
```

## Quick start

```js
const a = new Fraction(1, 3), b = new Fraction(1, 6);

Fraction.add(a, b);              // (1:2)
Fraction.mul(a, b);              // (1:18)
Fraction.div(a, b);              // (2:1)
Fraction.sub(a, 1);              // (-2:3)

new Fraction(2, 4);              // (1:2)  always reduced
Fraction.add("1/2", 0.25);       // (3:4)  strings and Numbers are accepted everywhere
Fraction.pow(Fraction(3, 2), 10);    // (59049:1024)

Fraction(1, 3).toFixed(30);      // "0.333333333333333333333333333333"
Fraction(1, 7).toPrecision(25);  // "0.1428571428571428571428571"
Fraction(22, 7).toNumber();      // 3.142857142857143
```

`Fraction` can be called with or without `new`. Called without `new` on a Fraction, it returns the same object.

## Numbers, BigInts and exactness

Number arithmetic is used as long as every intermediate result is a safe integer (|x| ≤ 2^53 − 1). Beyond that, the library switches to BigInt automatically:

```js
Fraction.mul(3**20, 3**20);           // (12157665459056928801:1)
Fraction.mul(3**20, 3**20).typeof();  // "bigint"

// The 40th harmonic number, 1/1 + 1/2 + ... + 1/40, exactly
let h = new Fraction(0);
for (let k = 1; k <= 40; k++) h = Fraction.add(h, new Fraction(1, k));
h;                 // (2078178381193813:485721041551200)
h.toFixed(20);     // "4.27854303893637598652"
```

A BigInt operand gives a BigInt result. Once a fraction is BigInt, results computed from it stay BigInt, even if they would fit in a Number again (as `h` above does). `typeof()` tells you which one a fraction holds.

## Converting from Numbers and strings

Every double is a fraction with a power-of-two denominator, and the constructor converts a non-integer Number exactly:

```js
Fraction(0.75);        // (3:4)
Fraction(0.1);         // (3602879701896397:36028797018963968)  the double nearest to 0.1
parseFraction("0.1");  // (1:10)  the decimal 0.1
```

Use `parseFraction()` when the input is a decimal written by a person, or use `Fraction.approximate()` to find a simple fraction close to a Number.

`parseFraction(s, sep = ":")` accepts:

```js
parseFraction("(3:4)");        // (3:4)
parseFraction("-6/8");         // (-3:4)   "/" is always accepted as well as the separator
parseFraction("1.5e-3");       // (3:2000)
parseFraction("0x1f:0b11");    // (31:3)
parseFraction("1:3n").typeof();   // "bigint"
parseFraction("5#8", "#");     // (5:8)
parseFraction("abc");          // (0:0)   anything invalid gives NaN
```

White space and outer parentheses are ignored. `Infinity` and `NaN` are accepted, and integers too large for a safe Number are read exactly as BigInt.

## Infinity and NaN

```js
Fraction(1, 0);                                       // (1:0)  +Infinity
Fraction(0, 0);                                       // (0:0)  NaN
Fraction.div(1, 0);                                   // (1:0)
Fraction.sub(Fraction.infinity, Fraction.infinity);   // (0:0)
Fraction.less(Fraction.nan, 1);                       // false
Fraction.notequal(Fraction.nan, 1);                   // true
```

As with Numbers, comparisons with NaN are false except `notequal()`. No function throws for the special values. The one exception is `Fraction.approximate()`, which throws a `RangeError` when the largest denominator is less than 1.

## Integer parts

```js
const f = Fraction(-7, 2);
f.whole();             // -3       truncated toward zero, as a Number or BigInt
f.fractionalPart();    // (-1:2)
f.reduce();            // [-3, (-1:2)]
Fraction.floor(f);     // (-4:1)
Fraction.ceil(f);      // (-3:1)
Fraction.round(f);     // (-4:1)   half away from zero, as C round()
Fraction.trunc(f);     // (-3:1)
```

## Continued fractions and rational approximation

```js
Fraction.approximate(Math.PI, 1000);              // (355:113)
Fraction.approximate(parseFraction("0.333"), 10); // (1:3)
Fraction.convergents(Math.PI, 40000);
// [(3:1), (22:7), (333:106), (355:113), (103993:33102), (104348:33215)]
Fraction.continuedFraction(parseFraction("3.14159"));
// [3n, 7n, 15n, 1n, 25n, 1n, 7n, 4n]
```

`approximate(x, maxDen)` returns the fraction closest to *x* with a denominator of at most `maxDen`. It uses the same algorithm and tie rule as Python's `Fraction.limit_denominator`. A Number is converted exactly first, so the terms are those of the double, not of a nearby real number.

## Using fractions in expressions

`valueOf()` gives the value *n/d* as a Number, and `Symbol.toPrimitive` gives the string form when JavaScript asks for a string:

```js
Fraction(1, 2) + 1;               // 1.5
Fraction(1, 3) < Fraction(1, 2);  // true
`${Fraction(3, 4)}`;              // "(3:4)"
```

Note that `f + ""` uses the default hint and gives the value (`"0.75"`), not `"(3:4)"`. Use `Fraction.equal()` or `Fraction.cmp()` for exact comparisons. `<` compares rounded doubles.

## API overview

**Functions** (all accept Fractions, Numbers, BigInts and strings):

| Group | Functions |
|---|---|
| Arithmetic | `add`, `sub`, `mul`, `div`, `pow` (integer exponent), `abs`, `sign` |
| Comparison | `cmp`, `equal`, `notequal`, `less`, `lessequal`, `greater`, `greaterequal` |
| Integer parts | `floor`, `ceil`, `round`, `trunc` |
| Approximation | `approximate`, `continuedFraction`, `convergents` |
| Other | `gcd`, `parseFraction` |

**Methods:**

| Group | Methods |
|---|---|
| Value | `negate`, `abs`, `inverse`, `whole`, `fractionalPart`, `reduce` |
| Tests | `isNaN`, `isFinite`, `isInteger`, `typeof` |
| Access | `numerator([v])`, `denominator([v])` (with an argument, these set the value; they are the only methods that change a fraction) |
| Output | `toString([radix])`, `toStringShort`, `toFixed`, `toPrecision`, `toExponential`, `toNumber`, `valueOf` |

**Constants** (frozen): `Fraction.zero`, `Fraction.one`, `Fraction.infinity`, `Fraction.nan`.

The user manual (`Fraction.pdf`) describes every function with its arguments, return value and examples.

## Upgrading from 01.03

Version 01.04 is a correctness release. Changes that can affect existing code:

- `abs()`, `inverse()` and `reduce()` return new values instead of changing the fraction.
- `reduce()` returns `[whole, fractionalPart]`.
- `valueOf()` returns *n/d*, not the numerator.
- `Fraction(0.5)` is stored as `(1:2)`.
- `parseFraction()` rejects strings with extra characters (`"abc1:2xyz"` was read as `1:2`) and returns NaN for invalid input.

The change record at the top of `fractionbase.js` lists every change.

## License

Copyright (c) 2021-2026 Henrik Vestermark. Subject to the Henrik Vestermark Software License Agreement; see the header of `fractionbase.js` and <https://www.hvks.com/license.html>.

Contact: hve@hvks.com
