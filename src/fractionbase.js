////////////////////////////////////////////////////////////////////////////
//
//                       Copyright (c) 2021-2026
//                       Henrik Vestermark
//                       Denmark
//
//                       All Rights Reserved
//
//   This source file is subject to the terms and conditions of the
//   Henrik Vestermark Software License Agreement which restricts the manner
//   in which it may be used.
//   Mail: hve@hvks.com
//
/////////////////////////////////////////////////////////////////////////////
//
// Module name     :   fractionbase.js
// Module ID Nbr   :
// Description     :   Javascript fraction base class
// --------------------------------------------------------------------------
// Change Record   :
//
// Version	Author/Date		Description of changes
// -------  ---------------	----------------------
// 01.01	HVE/07-Feb-2021	Initial release
// 01.02	HVE/28-Apr-2021 parseFraction expanded to add support for hexadecimal,
//							octal and binary numbers. Furthermore the splitting symbol
//							fraction ":" can now be change to other characters e.g. "#"
//							as it has been added as a second parameter with default
//							value ":"
// 01.03	HVE/17-May-2021 Added method .toNumber() converting a fraction to a floating
//							point number
// 01.04	2026-Nov-28     Correctness and robustness release.
//                          Exact results: Number arithmetic silently rounded products above 2^53
//                          (3^20*3^20 gave 12157665459056929000, the sum of 1/k for k=1..40 a wrong
//                          fraction). Now every Number product and sum is checked and the operation
//                          is redone in BigInt when it is not exact. A BigInt operand gives a BigInt result.
//                          Every fraction is reduced to lowest terms with a positive denominator when it
//                          is made, so equal(2/4, 1/2) is true (was false). Fraction(0,0)+x threw.
//                          IEEE 754 special values: 1:0 is +Infinity, -1:0 is -Infinity, 0:0 is NaN;
//                          x/0, 0/0, Inf-Inf, Inf*0 etc. follow IEEE. Comparisons with NaN are false.
//                          Methods return new objects: abs(), inverse() and reduce() changed the
//                          fraction itself (Fraction(Fraction.zero).inverse() turned Fraction.zero into 1:0).
//                          reduce() now returns [whole, fractional part]; new fractionalPart().
//                          Constants are frozen. Added Fraction.infinity and Fraction.nan.
//                          valueOf() returned the numerator (Fraction(1,2)+1 gave 2, "<" compared
//                          numerators); valueOf() and Symbol.toPrimitive now give the value n/d.
//                          Non-integer Numbers are converted exactly (every double is a fraction with a
//                          power-of-two denominator): Fraction(0.5) = 1:2 (was stored as 0.5:1).
//                          Mixed BigInt/Number comparisons threw TypeError. All functions accept
//                          Fractions, Numbers, BigInts and strings (add(1/2, 3) threw).
//                          toNumber() is correctly rounded, also for large BigInt fractions (was NaN).
//                          toFixed(), toExponential(), toPrecision() give the exact decimal value of the
//                          fraction (they formatted numerator and denominator separately, threw for BigInt,
//                          and toExponential(n) had a typo). toStringShort() tested d==0 instead of d==1.
//                          numerator(v)/denominator(v) converted BigInt values to Number (lost digits).
//                          parseFraction rewritten: anchored ("1.5:2" gave 5:2, "abc1:2xyz" gave 1:2),
//                          accepts "5", "-3/4", decimals "0.125" and "1.5e-3" exactly, Infinity, NaN, and
//                          large decimal integers without "n" exactly; the separator is escaped
//                          ("+" threw SyntaxError, "." matched any character); no deprecated RegExp.$n.
//                          New: Fraction.pow (integer exponent), floor, ceil, round, trunc, sign, cmp,
//                          isNaN(), isFinite(), isInteger(), Fraction.approximate (best rational
//                          approximation with a bounded denominator), Fraction.continuedFraction,
//                          Fraction.convergents. Node export.
//
// End of Change Record
//
/////////////////////////////////////////////////////////////////////////////

// Representation
// A fraction holds an integer numerator n and denominator d, both JavaScript Numbers
// (safe integers, |x| <= 2^53-1) or both BigInts. It is always reduced: gcd(|n|,d) = 1 and d > 0,
// except for the IEEE 754 special values 1:0 (+Infinity), -1:0 (-Infinity) and 0:0 (NaN).
// Number arithmetic is used while every intermediate result is a safe integer; otherwise the
// operation is done in BigInt. Once a fraction is BigInt, results computed from it stay BigInt.
// Functions and methods do not change their arguments; they return new fractions.

/// @brief Fraction constructor
///
/// Can be invoked as a constructor (with new) or as a conversion function.
/// Called as a conversion function with a Fraction argument, the same object is returned.
/// Each argument may be a Fraction, a Number (also non-integer, converted exactly; NaN and
/// ±Infinity give the IEEE special values), a BigInt or a string (see parseFraction).
/// The value is numerator/denominator, reduced to lowest terms.
///
/// @param {Fraction|Number|BigInt|String} [numerator=0]
/// @param {Fraction|Number|BigInt|String} [denominator=1]
/// @returns {Fraction}
///
/// @example
/// new Fraction(2, 4)      // (1:2)
/// Fraction(0.75)          // (3:4)
/// Fraction(1n, 3n)        // (1:3), BigInt
/// Fraction(1, 0)          // (1:0) = +Infinity
function Fraction()
	{
	if(!new.target)
		{// Invoked as Conversion
		if(arguments.length==1 && arguments[0] instanceof Fraction) return arguments[0];
		if(arguments.length>=2) return new Fraction(arguments[0],arguments[1]);
		if(arguments.length==1) return new Fraction(arguments[0]);
		return new Fraction();
		}
	// Invoke as an new constructor function
	let a = arguments.length >= 1 ? arguments[0] : 0, b = arguments.length >= 2 ? arguments[1] : 1;
	if (a === undefined) a = 0;
	if (b === undefined) b = 1;
	const x = Fraction._parts(a);
	if (b === 1) { Fraction._set(this, x[0], x[1]); return; }
	const y = Fraction._parts(b);
	// (x0/x1) / (y0/y1) = x0*y1 / (x1*y0)
	Fraction._set(this, Fraction._mul(x[0], y[1]), Fraction._mul(x[1], y[0]));
	}

/////////////////////////////////////////////////////////////////////////////
//
//  Internal helpers
//
/////////////////////////////////////////////////////////////////////////////

/// @brief Exact product of two integers. Number when the result is a safe integer, else BigInt
/// @private
Fraction._mul = function (a, b) {
    if (typeof a === "number" && typeof b === "number") {
        const p = a * b;
        if (Number.isSafeInteger(p)) return p;
    }
    return BigInt(a) * BigInt(b);
};

/// @brief Exact sum of two integers. Number when the result is a safe integer, else BigInt
/// @private
Fraction._add = function (a, b) {
    if (typeof a === "number" && typeof b === "number") {
        const s = a + b;
        if (Number.isSafeInteger(s)) return s;
    }
    return BigInt(a) + BigInt(b);
};

/// @brief An exact [numerator, denominator] pair (same type) for a Fraction, Number, BigInt or string
/// @private
Fraction._parts = function (v) {
    if (v instanceof Fraction) return [v.n, v.d];
    if (typeof v === "bigint") return [v, 1n];
    if (typeof v === "string") { const f = parseFraction(v); return [f.n, f.d]; }
    v = Number(v);
    if (isNaN(v)) return [0, 0];
    if (!isFinite(v)) return [v > 0 ? 1 : -1, 0];
    if (Number.isInteger(v)) return Number.isSafeInteger(v) ? [v, 1] : [BigInt(v), 1n];
    // A non-integer double is m*2^-k with |m| < 2^53: doubling it is exact
    let k = 0;
    while (!Number.isInteger(v)) { v *= 2; ++k; }
    return k <= 52 ? [v, Math.pow(2, k)] : [BigInt(v), 1n << BigInt(k)];
};

/// @brief Store n/d in f in canonical form: reduced, d > 0, or the special values ±1:0 and 0:0
/// @private
Fraction._set = function (f, n, d) {
    if (typeof n !== typeof d) { n = BigInt(n); d = BigInt(d); }
    const big = typeof n === "bigint", Z = big ? 0n : 0, O = big ? 1n : 1;
    if (d == Z) n = n > Z ? O : n < Z ? -O : Z;           // +Inf, -Inf, NaN
    else {
        if (d < Z) { n = -n; d = -d; }
        if (n == Z) { n = Z; d = O; }                      // also turns -0 into 0
        else {
            const g = Fraction.gcd(n, d);
            if (g != O) { n /= g; d /= g; }                // exact, also for Numbers
        }
    }
    f.n = n; f.d = d;
    return f;
};

/// @brief A new fraction n/d without parsing (n, d integers)
/// @private
Fraction._make = function (n, d) {
    return Fraction._set(Object.create(Fraction.prototype), n, d);
};

/// @brief Stand-in double for IEEE special-value arithmetic: ±Infinity, NaN, or the sign (-1, 0, 1) of a finite value
/// @private
Fraction._proxy = function (f) {
    if (f.d == 0) return f.n > 0 ? Infinity : f.n < 0 ? -Infinity : NaN;
    return f.n > 0 ? 1 : f.n < 0 ? -1 : 0;
};

/// @brief Result of an operation involving ±Infinity, NaN or a zero divisor, from the IEEE result r
/// @private
Fraction._special = function (r, big) {
    const O = big ? 1n : 1, Z = big ? 0n : 0;
    if (isNaN(r)) return Fraction._make(Z, Z);
    if (r === Infinity) return Fraction._make(O, Z);
    if (r === -Infinity) return Fraction._make(-O, Z);
    return Fraction._make(Z, O);                           // a finite result here is always 0 (e.g. 1/Infinity)
};

/// @brief True when one of the fractions is BigInt
/// @private
Fraction._big = function (a, b) {
    return typeof a.n === "bigint" || (b !== undefined && typeof b.n === "bigint");
};

/// @brief Integer part of n/d, truncated toward zero (d > 0); exact for Numbers and BigInts
/// @private
Fraction._trunc = function (n, d) {
    if (typeof n === "bigint") return n / d;
    return (n - n % d) / d;
};

/// @brief Greatest common divisor (non-negative) of two integers; Numbers or BigInts
Fraction.gcd = function (a, b)
    {
    if (typeof a !== typeof b) { a = BigInt(a); b = BigInt(b); }
    if (a < 0) a = -a;
    if (b < 0) b = -b;
    while (b != 0) { const t = a % b; a = b; b = t; }
    return a;
    };

// Class properties (frozen, so a shared constant cannot be changed by accident)
Fraction.zero = Object.freeze(new Fraction());
Fraction.one = Object.freeze(new Fraction(1));
Fraction.infinity = Object.freeze(new Fraction(1, 0));
Fraction.nan = Object.freeze(new Fraction(0, 0));

/////////////////////////////////////////////////////////////////////////////
//
//  Class Prototypes
//
/////////////////////////////////////////////////////////////////////////////

/// @brief Kept for compatibility; a fraction is always in canonical form
Fraction.prototype._check = function () { return this; };
Fraction.prototype._normalize = function () { return this; };

/// @brief -x
Fraction.prototype.negate = function () { return Fraction._make(-this.n, this.d); };

/// @brief |x|
Fraction.prototype.abs = function () { return Fraction._make(this.n < 0 ? -this.n : this.n, this.d); };

/// @brief 1/x. 1/0 = +Infinity, 1/Infinity = 0, 1/NaN = NaN
Fraction.prototype.inverse = function () { return Fraction._make(this.d, this.n); };

/// @brief "number" when numerator and denominator are Numbers, "bigint" when they are BigInts
Fraction.prototype.typeof = function () { return typeof this.n === "bigint" ? "bigint" : "number"; };

/// @brief True for 0:0
Fraction.prototype.isNaN = function () { return this.d == 0 && this.n == 0; };
/// @brief True unless ±Infinity or NaN
Fraction.prototype.isFinite = function () { return this.d != 0; };
/// @brief True when the denominator is 1
Fraction.prototype.isInteger = function () { return this.d == 1; };

/// @brief Gets the numerator, or sets it to v and returns the new (reduced) numerator
///
/// This and denominator(v) are the only methods that change the fraction.
/// The value becomes v/d with the old denominator d, reduced; v may be any value the constructor accepts.
Fraction.prototype.numerator = function ()
    {
    if (arguments.length >= 1) { const f = new Fraction(arguments[0], this.d); this.n = f.n; this.d = f.d; }
    return this.n;
    };

/// @brief Gets the denominator, or sets it to v and returns the new (reduced) denominator
///
/// The value becomes n/v with the old numerator n, reduced.
Fraction.prototype.denominator = function ()
    {
    if (arguments.length >= 1) { const f = new Fraction(this.n, arguments[0]); this.n = f.n; this.d = f.d; }
    return this.d;
    };

/// @brief The value as a double, correctly rounded (round to nearest, ties to even)
///
/// For Number fractions n/d is one IEEE division of two exact values. For BigInt fractions
/// the quotient is formed with 64+ bits and a sticky bit and rounded once; results in the
/// subnormal range are rounded by hand at 2^-1074.
Fraction.prototype.toNumber = function ()
    {
    let n = this.n, d = this.d;
    if (d == 0) return n > 0 ? Infinity : n < 0 ? -Infinity : NaN;
    if (typeof n === "number") return n / d;
    const LIM = 9007199254740992n;                         // 2^53: both convert exactly
    if (d <= LIM && n <= LIM && n >= -LIM) return Number(n) / Number(d);
    const neg = n < 0n;
    if (neg) n = -n;
    const bits = x => x.toString(2).length;
    const e = bits(n) - bits(d);                           // n/d in [2^(e-1), 2^(e+1))
    let x;
    if (e <= -1022) {
        // Subnormal or near the bottom of the normal range: integer multiples of 2^-1074 with 2 guard bits
        const N = n << 1076n;
        let q = N / d;
        const sticky = N % d !== 0n;
        const g = q & 3n;
        q >>= 2n;
        if (g > 2n || (g === 2n && (sticky || (q & 1n) === 1n))) q += 1n;
        x = Number(q) * Math.pow(2, -1074);
    } else {
        const s = 64 - e;                                  // quotient gets 64-65 bits
        let N = n, D = d;
        if (s >= 0) N <<= BigInt(s); else D <<= BigInt(-s);
        let q = N / D;
        if (N % D !== 0n) q |= 1n;                         // sticky bit
        x = Number(q);                                     // one rounding to 53 bits
        let k = -s;
        while (k > 1000) { x *= Math.pow(2, 1000); k -= 1000; }
        while (k < -1000) { x *= Math.pow(2, -1000); k += 1000; }
        x *= Math.pow(2, k);
    }
    return neg ? -x : x;
    };

/// @brief valueOf gives the value n/d as a double, so Fraction(1,2) + 1 = 1.5 and < compares values
Fraction.prototype.valueOf = function () { return this.toNumber(); };

/// @brief String hint gives toString(), number and default hints give toNumber()
Fraction.prototype[Symbol.toPrimitive] = function (hint) {
    if (hint === "string") return this.toString();
    return this.toNumber();
};

/// @brief "(n:d)", with an optional radix for both numbers
Fraction.prototype.toString = function ()
    {if(arguments.length<1) return "("+this.n.toString() + ":" + this.d.toString()+")";
     else return "("+this.n.toString(arguments[0]) + ":" + this.d.toString(arguments[0])+")";
    };

/// @brief "n" for an integer, otherwise "(n:d)"
Fraction.prototype.toStringShort = function ()
    {if(this.d==1) return this.n.toString(); else return "("+this.n.toString()+":"+this.d.toString()+")";
    };

/// @brief round(N/D) half away from zero for BigInts N >= 0, D > 0
/// @private
Fraction._roundDiv = function (N, D) {
    let q = N / D;
    if (2n * (N - q * D) >= D) q += 1n;
    return q;
};

/// @brief Exactly p significant decimal digits of |n/d| (> 0), rounded half away from zero
/// @private
/// @returns {Array} [digit string of length p, decimal exponent e] with |n/d| ≈ 0.d1d2..dp × 10^(e+1)
Fraction._sigDigits = function (n, d, p) {
    n = BigInt(n); d = BigInt(d);
    if (n < 0n) n = -n;
    const a = n.toString().length, b = d.toString().length;
    let e = a - b;                                         // e is a-b or a-b-1
    if (e >= 0 ? n < d * 10n ** BigInt(e) : n * 10n ** BigInt(-e) < d) --e;
    const sh = p - 1 - e;
    let m = sh >= 0 ? Fraction._roundDiv(n * 10n ** BigInt(sh), d) : Fraction._roundDiv(n, d * 10n ** BigInt(-sh));
    if (m === 10n ** BigInt(p)) { m = 10n ** BigInt(p - 1); ++e; }
    return [m.toString(), e];
};

/// @brief The exact value with f digits after the decimal point, rounded half away from zero
///
/// Unlike Number.toFixed this is exact for any fraction and any f >= 0: Fraction(1,3).toFixed(30)
/// gives 30 threes. ±Infinity and NaN give "Infinity", "-Infinity" and "NaN".
/// @param {Number} [f=0] - Digits after the decimal point
Fraction.prototype.toFixed = function (f)
    {
    if (this.d == 0) return String(this.toNumber());
    f = f === undefined ? 0 : Math.max(0, Math.floor(Number(f)));
    const n = BigInt(this.n), d = BigInt(this.d);
    const m = Fraction._roundDiv((n < 0n ? -n : n) * 10n ** BigInt(f), d).toString().padStart(f + 1, "0");
    const s = f > 0 ? m.slice(0, m.length - f) + "." + m.slice(m.length - f) : m;
    return (n < 0n ? "-" : "") + s;
    };

/// @brief The exact value in exponential notation with f digits after the point
///
/// Without an argument, the same as toNumber().toExponential().
Fraction.prototype.toExponential = function (f)
    {
    if (f === undefined || this.d == 0) return this.toNumber().toExponential();
    f = Math.max(0, Math.floor(Number(f)));
    if (this.n == 0) return "0" + (f > 0 ? "." + "0".repeat(f) : "") + "e+0";
    const [m, e] = Fraction._sigDigits(this.n, this.d, f + 1);
    return (this.n < 0 ? "-" : "") + m[0] + (f > 0 ? "." + m.slice(1) : "") + "e" + (e < 0 ? "-" : "+") + Math.abs(e);
    };

/// @brief The exact value with p significant digits, fixed or exponential notation as Number.toPrecision
///
/// Without an argument, the same as toNumber().toString().
Fraction.prototype.toPrecision = function (p)
    {
    if (p === undefined || this.d == 0) return this.toNumber().toString();
    p = Math.max(1, Math.floor(Number(p)));
    if (this.n == 0) return "0" + (p > 1 ? "." + "0".repeat(p - 1) : "");
    const [m, e] = Fraction._sigDigits(this.n, this.d, p);
    const sign = this.n < 0 ? "-" : "";
    if (e < -6 || e >= p) return sign + m[0] + (p > 1 ? "." + m.slice(1) : "") + "e" + (e < 0 ? "-" : "+") + Math.abs(e);
    if (e >= 0) return sign + m.slice(0, e + 1) + (e + 1 < p ? "." + m.slice(e + 1) : "");
    return sign + "0." + "0".repeat(-e - 1) + m;
    };

/// @brief The integer part, truncated toward zero, as a Number or BigInt (±Infinity and NaN as Numbers)
Fraction.prototype.whole = function ()
	{
	if (this.d == 0) return this.toNumber();
	return Fraction._trunc(this.n, this.d);
	};

/// @brief x - trunc(x) as a new fraction (same sign as x). Infinity gives 0 and NaN gives NaN, as C modf
Fraction.prototype.fractionalPart = function ()
	{
	const big = typeof this.n === "bigint";
	if (this.d == 0) return this.isNaN() ? this : Fraction._make(big ? 0n : 0, big ? 1n : 1);
	return Fraction._make(this.n % this.d, this.d);
	};

/// @brief [whole(), fractionalPart()]: the whole number and the remaining proper fraction
///
/// Up to version 01.03 reduce() returned the whole number and changed the fraction into the remainder.
Fraction.prototype.reduce = function () { return [this.whole(), this.fractionalPart()]; };

/////////////////////////////////////////////////////////////////////////////
//
//  Class functions. All accept Fractions, Numbers, BigInts and strings.
//
/////////////////////////////////////////////////////////////////////////////

/// @brief a + b
Fraction.add = function (a, b)
    {
    a = Fraction(a); b = Fraction(b);
    if (a.d == 0 || b.d == 0) return Fraction._special(Fraction._proxy(a) + Fraction._proxy(b), Fraction._big(a, b));
    const M = Fraction._mul;
    return Fraction._make(Fraction._add(M(a.n, b.d), M(b.n, a.d)), M(a.d, b.d));
    };

/// @brief a - b
Fraction.sub = function (a, b) { return Fraction.add(a, Fraction(b).negate()); };

/// @brief a * b. Common factors are cancelled first, so the products stay small
Fraction.mul = function (a, b)
    {
    a = Fraction(a); b = Fraction(b);
    if (a.d == 0 || b.d == 0) return Fraction._special(Fraction._proxy(a) * Fraction._proxy(b), Fraction._big(a, b));
    if (a.n == 0 || b.n == 0) return Fraction._make(Fraction._big(a, b) ? 0n : 0, Fraction._big(a, b) ? 1n : 1);
    let an = a.n, ad = a.d, bn = b.n, bd = b.d;
    if (typeof an !== typeof bn) { an = BigInt(an); ad = BigInt(ad); bn = BigInt(bn); bd = BigInt(bd); }
    const g1 = Fraction.gcd(an, bd), g2 = Fraction.gcd(bn, ad);
    return Fraction._make(Fraction._mul(an / g1, bn / g2), Fraction._mul(ad / g2, bd / g1));
    };

/// @brief a / b. x/0 = ±Infinity, 0/0 = NaN, as IEEE 754
Fraction.div = function (a, b)
    {
    a = Fraction(a); b = Fraction(b);
    if (a.d == 0 || b.d == 0 || b.n == 0) return Fraction._special(Fraction._proxy(a) / Fraction._proxy(b), Fraction._big(a, b));
    return Fraction.mul(a, b.inverse());
    };

/// @brief a^k for an integer k (Number, BigInt or an integer fraction)
///
/// pow(x, 0) = 1 (also for NaN, as Math.pow), pow(0, -1) = +Infinity. A non-integer k gives NaN.
Fraction.pow = function (a, k)
    {
    a = Fraction(a);
    if (k instanceof Fraction) { if (k.d != 1) return Fraction.nan; k = k.n; }
    if (typeof k !== "bigint") { k = Number(k); if (!Number.isInteger(k)) return Fraction._make(Fraction._big(a) ? 0n : 0, Fraction._big(a) ? 0n : 0); }
    if (k == 0) return Fraction._big(a) ? Fraction._make(1n, 1n) : Fraction.one;
    if (a.d == 0 || a.n == 0) return Fraction._special(Math.pow(Fraction._proxy(a) === 0 ? 0 : Fraction._proxy(a), Number(k)), Fraction._big(a));
    let neg = k < 0, e = neg ? -k : k;
    let n = a.n, d = a.d;
    if (neg) { const t = n; n = d; d = t; }
    // n and d are coprime, so n^e and d^e are too: no reduction needed
    let rn = typeof n === "bigint" ? 1n : 1, rd = rn;
    const two = typeof e === "bigint" ? 2n : 2;
    while (e > 0) {
        if (e % two == 1) { rn = Fraction._mul(rn, n); rd = Fraction._mul(rd, d); }
        e = typeof e === "bigint" ? e / 2n : Math.floor(e / 2);
        if (e > 0) { n = Fraction._mul(n, n); d = Fraction._mul(d, d); }
    }
    return Fraction._make(rn, rd);
    };

/// @brief -1, 0 or 1 by the order of a and b; NaN when either is NaN
Fraction.cmp = function (a, b)
    {
    a = Fraction(a); b = Fraction(b);
    if (a.isNaN() || b.isNaN()) return NaN;
    if (a.d == 0 || b.d == 0) {
        const pa = a.d == 0 ? Fraction._proxy(a) : 0, pb = b.d == 0 ? Fraction._proxy(b) : 0;
        if (pa !== pb || pa !== 0) return pa < pb ? -1 : pa > pb ? 1 : 0;
    }
    const l = Fraction._mul(a.n, b.d), r = Fraction._mul(b.n, a.d);   // < and > work across Number/BigInt
    return l < r ? -1 : l > r ? 1 : 0;
    };

/// @brief Comparisons. With NaN all are false except notequal, as IEEE 754
Fraction.equal = function (a, b) { return Fraction.cmp(a, b) === 0; };
Fraction.notequal = function (a, b) { return !Fraction.equal(a, b); };
Fraction.less = function (a, b) { return Fraction.cmp(a, b) < 0; };
Fraction.lessequal = function (a, b) { return Fraction.cmp(a, b) <= 0; };
Fraction.greater = function (a, b) { return Fraction.cmp(a, b) > 0; };
Fraction.greaterequal = function (a, b) { return Fraction.cmp(a, b) >= 0; };

/// @brief |a| as a new fraction
Fraction.abs = function (a) { return Fraction(a).abs(); };

/// @brief -1, 0 or 1 (NaN for NaN)
Fraction.sign = function (a) { a = Fraction(a); return a.isNaN() ? NaN : a.n > 0 ? 1 : a.n < 0 ? -1 : 0; };

/// @brief Integer parts as fractions: trunc toward zero, floor, ceil, and round half away from zero
///        (as C round). ±Infinity and NaN are returned unchanged.
Fraction.trunc = function (a)
    {
    a = Fraction(a);
    if (a.d == 0) return a;
    return Fraction._make(Fraction._trunc(a.n, a.d), typeof a.n === "bigint" ? 1n : 1);
    };
Fraction.floor = function (a)
    {
    a = Fraction(a);
    if (a.d == 0 || a.d == 1) return a;
    const t = Fraction.trunc(a);
    return a.n < 0 ? Fraction.sub(t, 1) : t;
    };
Fraction.ceil = function (a)
    {
    a = Fraction(a);
    if (a.d == 0 || a.d == 1) return a;
    const t = Fraction.trunc(a);
    return a.n > 0 ? Fraction.add(t, 1) : t;
    };
Fraction.round = function (a)
    {
    a = Fraction(a);
    if (a.d == 0 || a.d == 1) return a;
    const h = Fraction.add(a.abs(), new Fraction(1, 2));
    const r = Fraction.trunc(h);
    return a.n < 0 ? r.negate() : r;
    };

/////////////////////////////////////////////////////////////////////////////
//
//  Continued fractions and best rational approximation
//
/////////////////////////////////////////////////////////////////////////////

/// @brief floor(a/b) for BigInts, b > 0
/// @private
Fraction._floorDiv = function (a, b) {
    const q = a / b;
    return (a % b !== 0n && a < 0n) ? q - 1n : q;
};

/// @brief The terms [a0; a1, a2, ...] of the continued fraction of x (exact, finite for a fraction)
///
/// A Number x is first converted exactly, so the terms are those of the double, not of a nearby real.
/// @param {Fraction|Number|BigInt|String} x
/// @param {Number} [maxTerms] - Stop after this many terms
/// @returns {Array} terms as BigInts (empty for ±Infinity and NaN)
Fraction.continuedFraction = function (x, maxTerms)
    {
    x = Fraction(x);
    if (x.d == 0) return [];
    let n = BigInt(x.n), d = BigInt(x.d);
    const out = [];
    while (d !== 0n && (maxTerms === undefined || out.length < maxTerms)) {
        const a = Fraction._floorDiv(n, d);
        out.push(a);
        [n, d] = [d, n - a * d];
    }
    return out;
    };

/// @brief The convergents h_k/k_k of the continued fraction of x, while k_k <= maxDen
/// @param {Fraction|Number|BigInt|String} x
/// @param {Number|BigInt} [maxDen] - Largest denominator (no limit when omitted)
/// @returns {Array} Fractions; the last one equals x when maxDen allows it
Fraction.convergents = function (x, maxDen)
    {
    const terms = Fraction.continuedFraction(x);
    const lim = maxDen === undefined ? undefined : BigInt(maxDen);
    const out = [];
    let h0 = 0n, h1 = 1n, k0 = 1n, k1 = 0n;
    for (const a of terms) {
        const h = a * h1 + h0, k = a * k1 + k0;
        if (lim !== undefined && k > lim) break;
        out.push(Fraction._fit(h, k, x));
        h0 = h1; h1 = h; k0 = k1; k1 = k;
    }
    return out;
    };

/// @brief n/d as a Number fraction when both fit and the source was not BigInt
/// @private
Fraction._fit = function (n, d, src) {
    const LIM = 9007199254740991n;
    if (!Fraction._big(Fraction(src)) && n <= LIM && n >= -LIM && d <= LIM) return Fraction._make(Number(n), Number(d));
    return Fraction._make(n, d);
};

/// @brief The fraction closest to x with denominator at most maxDen (best rational approximation)
///
/// Uses the continued fraction of x and the last semiconvergent, the same algorithm and tie rule
/// as Python's Fraction.limit_denominator. approximate(3.141592653589793, 1000) = 355:113.
/// ±Infinity and NaN are returned unchanged.
/// @param {Fraction|Number|BigInt|String} x
/// @param {Number|BigInt} maxDen - Largest denominator, at least 1
Fraction.approximate = function (x, maxDen)
    {
    x = Fraction(x);
    const N = BigInt(maxDen);
    if (N < 1n) throw new RangeError("maxDen should be at least 1");
    if (x.d == 0 || BigInt(x.d) <= N) return x;
    let p0 = 0n, q0 = 1n, p1 = 1n, q1 = 0n;
    let n = BigInt(x.n), d = BigInt(x.d);
    const D = d;
    for (;;) {
        const a = Fraction._floorDiv(n, d);
        const q2 = q0 + a * q1;
        if (q2 > N) break;
        [p0, q0, p1, q1] = [p1, q1, p0 + a * p1, q2];
        [n, d] = [d, n - a * d];
    }
    const k = (N - q0) / q1;
    if (2n * d * (q0 + k * q1) <= D) return Fraction._fit(p1, q1, x);
    return Fraction._fit(p0 + k * p1, q0 + k * q1, x);
    };

/////////////////////////////////////////////////////////////////////////////
//
//  parseFraction()
//
/////////////////////////////////////////////////////////////////////////////

/// @brief Parses a fraction from a string
///
/// Accepts, with white space ignored and optional outer parentheses:
/// - "a:b" or "a/b" (the separator is ":" by default and can be changed, "/" is always accepted)
/// - "a" alone (an integer or decimal)
/// where a and b are each one of
/// - a decimal integer, optionally with the BigInt suffix n: 123, -45n
/// - a hexadecimal, octal or binary integer, optionally with n: 0x1f, 0o17, 0b101n
/// - a decimal number with a point and/or exponent, converted exactly: 0.125, 1.5e-3
/// - Infinity or NaN
/// Integers too large for a safe Number are read exactly as BigInt. A suffix n makes the result BigInt.
/// Decimal exponents beyond ±100000 give ±Infinity or 0.
/// Anything else gives NaN (0:0).
///
/// @param {String} s
/// @param {String} [sep=":"] - Separator between numerator and denominator
/// @returns {Fraction}
///
/// @example
/// parseFraction("(3:4)")      // (3:4)
/// parseFraction("-6/8")       // (-3:4)
/// parseFraction("0.125")      // (1:8)
/// parseFraction("0x1f:0b11")  // (31:3)
/// parseFraction("1:3n")       // (1:3), BigInt
function parseFraction(s,sep=":")
	{
	if (s instanceof Fraction) return s;
	if (typeof s === "number" || typeof s === "bigint") return new Fraction(s);
	s = String(s).replace(/\s+/g, "");                     // Remove all white spaces
	const m0 = /^\((.*)\)$/.exec(s);
	if (m0) s = m0[1];
	const NUM = "[+-]?(?:0[xX][0-9a-fA-F]+n?|0[oO][0-7]+n?|0[bB][01]+n?|\\d+n|(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?|Infinity|NaN)";
	const esc = String(sep).replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
	const m = new RegExp("^(" + NUM + ")(?:(?:" + esc + "|/)(" + NUM + "))?$").exec(s);
	if (!m) return new Fraction(NaN);
	let big = false;
	// One number as an exact [n, d] pair
	const num = function (t) {
		let sign = 1;
		if (t[0] === "+" || t[0] === "-") { if (t[0] === "-") sign = -1; t = t.slice(1); }
		if (t === "Infinity") return [sign, 0];
		if (t === "NaN") return [0, 0];
		if (t.endsWith("n")) { big = true; const v = BigInt(t.slice(0, -1)); return [sign < 0 ? -v : v, 1n]; }
		if (/^0[xXoObB]/.test(t)) {
			const v = BigInt(t);
			return v <= 9007199254740991n ? [sign * Number(v), 1] : [sign < 0 ? -v : v, 1n];
		}
		const dm = /^(\d*)\.?(\d*)(?:[eE]([+-]?\d+))?$/.exec(t);
		const digits = (dm[1] + dm[2]).replace(/^0+(?=\d)/, "") || "0";
		let e = (dm[3] ? parseInt(dm[3], 10) : 0) - dm[2].length;
		if (/^0+$/.test(digits)) return [0, 1];
		if (e > 100000) return [sign, 0];
		if (e < -100000) return [0, 1];
		let N = BigInt(digits), D = 1n;
		if (e >= 0) N *= 10n ** BigInt(e); else D = 10n ** BigInt(-e);
		if (sign < 0) N = -N;
		const LIM = 9007199254740991n;
		return (N <= LIM && N >= -LIM && D <= LIM) ? [Number(N), Number(D)] : [N, D];
	};
	const a = num(m[1]), b = m[2] !== undefined ? num(m[2]) : [1, 1];
	let f = Fraction._make(Fraction._mul(a[0], b[1]), Fraction._mul(a[1], b[0]));
	if (big && typeof f.n !== "bigint") f = Fraction._make(BigInt(f.n), BigInt(f.d));
	return f;
	}

// Make the library usable from Node.js as well (no effect in a browser)
if (typeof module !== "undefined" && module.exports) {
    module.exports = { Fraction: Fraction, parseFraction: parseFraction };
}
