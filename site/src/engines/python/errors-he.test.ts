import { describe, expect, it } from 'vitest';
import { translatePythonError } from './errors-he';

const tb = (last: string, line = 3) =>
  `Traceback (most recent call last):\n  File "/lib/python3.14/site-packages/_pyodide/_base.py", line 500, in eval_code\n    .run(globals, locals)\n  File "<exec>", line ${line}, in <module>\n${last}`;

describe('translatePythonError', () => {
  it.each([
    ["NameError: name 'x' is not defined", /"x" לא הוגדרו/],
    ["TypeError: unsupported operand type(s) for +: 'int' and 'str'", /int ל-str/],
    ['TypeError: can only concatenate str (not "int") to str', /str\(\)/],
    ["KeyError: 'agent'", /'agent'/],
    ['IndexError: list index out of range', /אינדקס/],
    ["AttributeError: 'list' object has no attribute 'append2'", /append2/],
    ['ZeroDivisionError: division by zero', /חילוק באפס/],
    ["ModuleNotFoundError: No module named 'requests'", /requests/],
    ["ValueError: invalid literal for int() with base 10: 'abc'", /'abc'/],
    ['RecursionError: maximum recursion depth exceeded', /רקורסיה/],
    ['AssertionError: totals differ', /totals differ/],
    ["FileNotFoundError: [Errno 44] No such file or directory: 'a.csv'", /a\.csv/],
  ])('%s', (last, expected) => {
    const he = translatePythonError(tb(last));
    expect(he).toMatch(expected);
    expect(he).toContain('בשורה 3');
  });

  it('explains syntax errors', () => {
    expect(translatePythonError(tb("SyntaxError: '(' was never closed"))).toMatch(/סוגר \(/);
    expect(translatePythonError(tb("IndentationError: expected an indented block after 'if' statement on line 2"))).toMatch(/הזחה/);
    expect(translatePythonError(tb("SyntaxError: expected ':'"))).toMatch(/נקודתיים/);
  });

  it('falls back to the exception type and message', () => {
    expect(translatePythonError(tb('OverflowError: too big'))).toMatch(/OverflowError: too big/);
  });

  it('works for a bare one-line message', () => {
    expect(translatePythonError('ZeroDivisionError: division by zero')).toMatch(/חילוק באפס/);
  });

  describe('PySpark (mini-Spark)', () => {
    const spark = (cls: string, msg: string, mod = 'captured') => tb(`pyspark.errors.exceptions.${mod}.${cls}: ${msg}`);
    it.each([
      [
        spark('AnalysisException', '[UNRESOLVED_COLUMN.WITH_SUGGESTION] A column or function parameter with name `amout` cannot be resolved. Did you mean one of the following? [`agent`, `amount`]. SQLSTATE: 42703'),
        /העמודה amout לא קיימת.*agent, amount/,
      ],
      [spark('AnalysisException', '[TABLE_OR_VIEW_NOT_FOUND] The table or view `paymnets` cannot be found. Verify the spelling. SQLSTATE: 42P01'), /הטבלה או התצוגה paymnets.*createOrReplaceTempView/],
      [spark('AnalysisException', '[UNRESOLVED_ROUTINE] Cannot resolve function `nofn` on search path. SQLSTATE: 42883'), /הפונקציה nofn/],
      [spark('AnalysisException', '[AMBIGUOUS_REFERENCE] Reference `agent_id` is ambiguous, could be: [`agent_id`, `agent_id`]. SQLSTATE: 42704'), /agent_id.*alias/],
      [spark('AnalysisException', '[PATH_ALREADY_EXISTS] Path file:/tmp/out already exists. Set mode as "overwrite" to overwrite the existing path. SQLSTATE: 42K04'), /overwrite/],
      [spark('ParseException', '[PARSE_SYNTAX_ERROR] Syntax error in the SQL text. SQLSTATE: 42601'), /מחרוזת ה-SQL/],
      [spark('NumberFormatException', `[CAST_INVALID_INPUT] The value 'abc' of the type "STRING" cannot be cast to "INT" because it is malformed.`), /'abc'.*INT/],
      [
        tb(
          'pyspark.errors.exceptions.base.PythonException: [UDF_PYTHON_ERROR] Execution of function failed - an exception was thrown from the Python worker.\nInvalid Input Error: Python exception occurred while executing the UDF: ZeroDivisionError: division by zero',
        ),
        /UDF.*ZeroDivisionError: division by zero/,
      ],
      [spark('PySparkNotImplementedError', '[NOT_SUPPORTED_IN_SIMULATION] `DataFrame.rdd` is not available. RDD אינו נתמך', 'base'), /לא תומכת.*rdd/],
    ])('%#', (raw, expected) => {
      expect(translatePythonError(raw)).toMatch(expected);
    });
  });
});
