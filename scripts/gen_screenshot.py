"""Render the TypeScript sample with the Red Dragon theme colors into a PNG screenshot."""
from pygments import highlight
from pygments.lexers import TypeScriptLexer
from pygments.formatters import ImageFormatter
from pygments.style import Style
from pygments.token import (
    Keyword, Name, Comment, String, Error, Number, Operator,
    Punctuation, Token, Generic
)

BG = "#0e0506"
FG = "#e2a528"
COMMENT = "#4a4d4e"
KEYWORD = "#C792EA"
FUNC = "#5CC8FF"
STRING = "#6DA34D"
CLASS = "#e2a528"
NUMBER = "#F1E9DA"
VAR = "#C8B8DB"
TAG = "#f07178"
PUNCT = "#e2a528"


class RedDragonStyle(Style):
    background_color = BG
    styles = {
        Token: FG,
        Comment: f"italic {COMMENT}",
        Keyword: KEYWORD,
        Keyword.Constant: KEYWORD,
        Keyword.Declaration: KEYWORD,
        Name.Function: FUNC,
        Name.Class: CLASS,
        Name.Decorator: f"italic {FUNC}",
        Name.Builtin: CLASS,
        Name.Variable: VAR,
        Name.Attribute: TAG,
        String: STRING,
        Number: NUMBER,
        Operator: PUNCT,
        Punctuation: PUNCT,
        Error: "#FF5370",
        Generic: FG,
    }


with open("/Users/beto/.vscode/extensions/red-dragon/scripts/sample.ts") as f:
    code = f.read()

formatter = ImageFormatter(
    style=RedDragonStyle,
    font_name="Menlo",
    font_size=20,
    line_numbers=True,
    line_number_bg=BG,
    line_number_fg=COMMENT,
    line_pad=6,
    image_pad=24,
)

result = highlight(code, TypeScriptLexer(), formatter)
with open("/Users/beto/.vscode/extensions/red-dragon/screenshot.png", "wb") as out:
    out.write(result)

print("screenshot saved")
