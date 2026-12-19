"""Двигун автомонтажу TikTok-оглядів кросівок/одягу.

render(clips, music, out, text, style, opts):
  * викидає застиглі шматки кліпів, ріже під біт музики, вертикаль 1080x1920 (30/60 fps);
  * наїзди камери, переходи, кольорові «луки», різкість, віньєтка, плівкове зерно, смуга прогресу;
  * хук + назва моделі + опис слово-за-словом, *слово* = акцентний колір, @нік;
  * музика з нормалізацією гучності (+ за бажанням оригінальний звук кліпів);
  * кодування на відеокарті (NVIDIA/Intel/AMD), якщо є, інакше x264.
Ключі text/style/opts — див. DEFAULT_TEXT, DEFAULT_STYLE, DEFAULT_OPTS.
"""
import array
import math
import os
import random
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

HERE = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(HERE, "fonts")
NOWIN = 0x08000000 if os.name == "nt" else 0  # не показувати чорне вікно ffmpeg на Windows
PW, PH = 1080, 1920                             # координати тексту (ASS); libass сам масштабує під чернетку

DEFAULT_TEXT = dict(hook="", name="", lines=(), handle="", cta="", position="Низ", word_anim=True,
                    hashtags="#кросівки #sneakers #взуття #outfit #fyp")
DEFAULT_STYLE = dict(font=os.path.join(FONTS, "RussoOne-Regular.ttf"), preset="Класика", accent="#FFD133", size=1.0)
DEFAULT_OPTS = dict(
    target=15.0, music_start=0.0, cut_len=1.0, beat_sync=True, order="Як у списку", cut_freeze=True,
    moments="Найдинамічніші", fit="Обрізати", speed=1.0, zoom=8, beat_punch=5, transition="Спалах", look="Яскравий", contrast=0, saturation=0, brightness=0,
    sharpen=True, vignette=False, grain=False, progress_bar=True,
    music_vol=100, orig_vol=0, fade_out=1.5, fps=30, quality="Максимальна", encoder="Авто", draft=False,
    logo="", logo_pos="Справа вгорі", logo_size=18, cover=True, caption=True,
    outro=False, outro_len=2.0, outro_bg="#0E1014")

# Кольори ASS: &HAABBGGRR (AA=00 — непрозорий). "A" = колір акценту.
# box — текст на плашці (Outline = відступ плашки); blur — розмиття обводки (неонове сяйво).
PRESETS = {
    "Класика": dict(c="&H00FFFFFF", o="&H00101010", b="&H90000000", box=False, ow=8, sh=6, caps=False, blur=0, anim="pop"),
    "Неон": dict(c="&H00FFFFFF", o="A", b="&H00000000", box=False, ow=5, sh=0, caps=True, blur=9, anim="pop"),
    "Плашка": dict(c="&H00FFFFFF", o="&H30000000", b="&H00000000", box=True, ow=16, sh=0, caps=False, blur=0, anim="pop"),
    "Стрітвір": dict(c="&H00000000", o="&H00FFFFFF", b="&H00000000", box=True, ow=16, sh=0, caps=True, blur=0, anim="pop",
                     key="&H002A2AFF"),  # на білій плашці акцент не читається — ключові слова червоні
    "Мінімал": dict(c="&H00FFFFFF", o="&H00000000", b="&H70000000", box=False, ow=0, sh=4, caps=False, blur=2, anim="fade"),
}
LOOKS = {
    "Натуральний": "",
    "Яскравий": "eq=contrast=1.07:saturation=1.18:brightness=0.01",
    "Холодний": "eq=contrast=1.08:saturation=1.05,colorbalance=rs=-0.05:bs=0.08:bm=0.05",
    "Теплий": "eq=contrast=1.05:saturation=1.12,colorbalance=rs=0.07:rm=0.05:bs=-0.06",
    "Кіно": "eq=contrast=1.12:saturation=0.92,colorbalance=rs=-0.05:bs=0.06:rh=0.06:bh=-0.05",
    "Ч/Б": "hue=s=0,eq=contrast=1.15",
}
TRANSITIONS = ("Без", "Спалах", "Затемнення", "Зум-ривок", "Глітч", "Мікс")
MOMENTS = ("Найдинамічніші", "По порядку")
FITS = ("Обрізати", "Розмитий фон")  # що робити з горизонтальними кліпами
BIN = 0.1                            # крок аналізу руху, с
IMAGE_EXT = (".jpg", ".jpeg", ".png", ".webp", ".bmp")  # фото теж можна ставити як кліпи
LOGO_POS = ("Справа вгорі", "Зліва вгорі", "Справа внизу", "Зліва внизу", "Тільки в кінці")
POP = "{\\fscx30\\fscy30\\alpha&HFF&\\t(0,150,\\fscx115\\fscy115\\alpha&H00&)\\t(150,260,\\fscx100\\fscy100)}"
POSITIONS = {"Низ": (2, 520), "Центр": (5, 0), "Верх": (8, 330)}
QUALITY = ("Максимальна", "Висока", "Швидка")
ENCODERS = {  # назва -> (кодек, параметри для кожної якості з QUALITY)
    "CPU (x264)": ("libx264", [["-preset", "slow", "-crf", "16"], ["-preset", "medium", "-crf", "18"],
                               ["-preset", "veryfast", "-crf", "20"]]),
    "NVIDIA": ("h264_nvenc", [["-preset", p, "-rc", "vbr", "-cq", q, "-b:v", "0"] for p, q in
                              (("p7", "17"), ("p5", "19"), ("p3", "21"))]),
    "Intel": ("h264_qsv", [["-preset", p, "-global_quality", q] for p, q in
                           (("veryslow", "17"), ("medium", "19"), ("veryfast", "21"))]),
    "AMD": ("h264_amf", [["-quality", p, "-rc", "cqp", "-qp_i", q, "-qp_p", q] for p, q in
                         (("quality", "17"), ("balanced", "19"), ("speed", "21"))]),
}


def ffmpeg_exe():
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return shutil.which("ffmpeg") or "ffmpeg"


def run(args, **kw):
    return subprocess.run([ffmpeg_exe(), "-hide_banner", *args], capture_output=True, text=True,
                          errors="replace", creationflags=NOWIN, **kw)


def probe(path):
    """(тривалість, чи є звук)."""
    log = run(["-i", path]).stderr
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", log)
    if not m:
        raise ValueError(f"Не можу прочитати файл: {path}")
    h, mi, s = m.groups()
    return int(h) * 3600 + int(mi) * 60 + float(s), "Audio:" in log


def duration(path):
    return probe(path)[0]


_enc = {}


def pick_encoder(choice):
    """Назва з ENCODERS. «Авто» — перша відеокарта, що реально кодує, інакше CPU."""
    if choice != "Авто":
        return choice
    if "auto" not in _enc:
        _enc["auto"] = "CPU (x264)"
        for name in ("NVIDIA", "Intel", "AMD"):
            if run(["-v", "error", "-f", "lavfi", "-i", "color=s=256x256:d=0.2", "-c:v", ENCODERS[name][0],
                    "-f", "null", "-"]).returncode == 0:
                _enc["auto"] = name
                break
    return _enc["auto"]


# ---------- шрифти й кольори ----------
def font_family(path):
    """Назва сімейства з таблиці name (TTF/OTF) — саме за нею libass шукає шрифт."""
    with open(path, "rb") as f:
        d = f.read()
    try:
        for i in range(struct.unpack(">H", d[4:6])[0]):
            tag, _, off, _ = struct.unpack(">4sIII", d[12 + 16 * i:28 + 16 * i])
            if tag != b"name":
                continue
            cnt, so = struct.unpack(">HH", d[off + 2:off + 6])
            names = {}
            for j in range(cnt):
                pid, _, _, nid, ln, o = struct.unpack(">6H", d[off + 6 + 12 * j:off + 18 + 12 * j])
                if nid == 1:
                    raw = d[off + so + o:off + so + o + ln]
                    names[pid] = raw.decode("utf-16-be" if pid in (0, 3) else "latin-1", "replace")
            if names:
                return names.get(3) or names.get(0) or next(iter(names.values()))
    except struct.error:
        pass
    raise ValueError(f"Не схоже на шрифт TTF/OTF: {os.path.basename(path)}")


def bundled_fonts():
    """{назва: шлях} для шрифтів із папки fonts."""
    out = {}
    for f in sorted(os.listdir(FONTS)):
        if f.lower().endswith((".ttf", ".otf")):
            try:
                out[font_family(os.path.join(FONTS, f))] = os.path.join(FONTS, f)
            except ValueError:
                pass
    return out


def ass_color(hex_rgb):
    h = hex_rgb.lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", h):
        raise ValueError(f"Колір має бути у форматі #RRGGBB, а не {hex_rgb}")
    return f"&H00{h[4:6]}{h[2:4]}{h[0:2]}".upper()


# ---------- аналіз ----------
def analyze(path, dur, cut_freeze=True):
    """Один прохід: інтервали без застиглої картинки + «рух» кожні BIN секунд."""
    vf = ("scale=160:-2," + ("freezedetect=n=0.003:d=0.6," if cut_freeze else "")
          + "select=gte(scene\\,0),metadata=print:file=-")
    r = run(["-i", path, "-vf", vf, "-an", "-f", "null", "-"])
    motion = [0.0] * (int(dur / BIN) + 1)
    for t, sc in re.findall(r"pts_time:([\d.]+)\s+lavfi\.scene_score=([\d.]+)", r.stdout):
        i = int(float(t) / BIN)
        if i < len(motion):
            motion[i] += min(float(sc), 0.3)  # різка зміна сцени не важить більше за рух
    s0, end = min(0.25, dur * 0.1), dur - min(0.15, dur * 0.05)  # без тремтливого старту/кінця
    st = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", r.stderr)]
    en = [float(x) for x in re.findall(r"freeze_end: ([\d.]+)", r.stderr)]
    en += [dur] * (len(st) - len(en))
    keep, cur = [], s0
    for a, b in zip(st, en):
        if a - cur > 0.4:
            keep.append((cur, a))
        cur = max(cur, b)
    if end - cur > 0.4:
        keep.append((cur, end))
    return keep or [(0.0, dur)], motion


def beats(path, start, length):
    """Біти: енергетичні онсети (10 мс) + автокореляція темпу 75–170 BPM + доводка до піків."""
    raw = subprocess.run([ffmpeg_exe(), "-v", "error", "-ss", str(start), "-t", str(length), "-i", path,
                          "-ac", "1", "-ar", "4000", "-f", "s16le", "-"],
                         capture_output=True, creationflags=NOWIN).stdout
    a = array.array("h", raw[: len(raw) // 2 * 2])
    env = [sum(map(abs, a[i:i + 40])) for i in range(0, len(a) - 40, 40)]
    o = [0] + [max(0, env[i] - env[i - 1]) for i in range(1, len(env))]
    if len(o) < 300 or max(o) == 0:
        return [i * 0.5 for i in range(int(length / 0.5) + 1)]  # тиша/коротко — сітка 120 BPM
    lag = max(range(35, 81), key=lambda l: sum(o[i] * o[i - l] for i in range(l, len(o))))
    ph = max(range(lag), key=lambda p: sum(o[p::lag]))
    out = []
    for g in range(ph, len(o), lag):  # фіксована сітка «пливе» — підтягуємо кожен біт до піку поруч
        lo, hi = max(0, g - 3), min(len(o), g + 4)
        out.append(max(range(lo, hi), key=o.__getitem__) / 100)
    return out


def plan_cuts(beat_times, target, cut_len):
    """Склейки на бітах: кожні n бітів (~cut_len с), від 0 до ~target. Музика зсувається на перший біт."""
    b0 = beat_times[0]
    period = (beat_times[-1] - b0) / max(1, len(beat_times) - 1) or 0.5
    n = max(1, round(cut_len / period))
    cuts = [t - b0 for t in beat_times[::n] if t - b0 <= target + 0.01]
    return b0, (cuts if len(cuts) >= 2 else [0.0, target])


class Source:
    """Видає ще не використані шматки кліпу: найдинамічніші або по порядку."""

    def __init__(self, path, cut_freeze=True):
        self.path = path
        self.image = path.lower().endswith(IMAGE_EXT)
        if self.image:  # фото: «нескінченне», рух дає наїзд камери
            self.audio, self.iv, self.motion, self.free = False, [(0.0, 0.0)], [], []
            return
        dur, self.audio = probe(path)
        self.iv, self.motion = analyze(path, dur, cut_freeze)
        self.free = [True] * len(self.motion)

    def take(self, d, best=False):
        if self.image:
            return 0.0, d
        n = max(1, math.ceil(d / BIN - 1e-6))
        for _ in range(2):
            starts = [s for a, b in self.iv for s in range(math.ceil(a / BIN), int(b / BIN) - n + 1)
                      if all(self.free[s:s + n])]
            if starts:
                s = max(starts, key=lambda s: sum(self.motion[s:s + n])) if best else starts[0]
                self.free[s:s + n] = [False] * n
                return s * BIN, d
            self.free = [True] * len(self.free)  # усе вже показали — друге коло
        a, b = max(self.iv, key=lambda x: x[1] - x[0])  # кліп коротший за шматок — сповільнимо
        return a, b - a


# ---------- текст ----------
def clean(s):
    return re.sub(r"[{}\\]", "", s).strip()


def ts(t):
    cs = round(max(0.0, t) * 100)
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


def words_markup(words, active, base, accent, anim):
    """Слова рядка до active; active — з анімацією (None = усі, без анімації); *ключові* — колір акценту."""
    parts = []
    for k, (w, is_key) in enumerate(words[: len(words) if active is None else active + 1]):
        fx = ""
        if k == active:
            fx = ("\\fscx70\\fscy70\\t(0,120,\\fscx112\\fscy112)\\t(120,200,\\fscx100\\fscy100)" if anim == "pop"
                  else "\\alpha&HFF&\\t(0,180,\\alpha&H00&)")
        parts.append(f"{{\\c{accent if is_key else base}&{fx}}}{w}")
    return " ".join(parts)


def build_ass(path, cuts, text=None, style=None, outro=False):
    """outro=True: останній відрізок cuts — кінцівка з логотипом (заклик і нік під логотипом)."""
    tx, st = {**DEFAULT_TEXT, **(text or {})}, {**DEFAULT_STYLE, **(style or {})}
    p = PRESETS[st["preset"]]
    acc, k, font = ass_color(st["accent"]), float(st["size"]), font_family(st["font"])
    key = p.get("key", acc)
    up = (lambda x: x.upper()) if p["caps"] else (lambda x: x)
    blur = f"{{\\blur{p['blur']}}}" if p["blur"] else ""
    total, hook = cuts[-1], clean(tx["hook"])
    hook_seg = 1
    while hook_seg < len(cuts) - 1 - outro and cuts[hook_seg] < 1.6:  # хук тримаємо мінімум ~1.6 с
        hook_seg += 1
    hook_end = cuts[hook_seg] if hook else 0.0
    ev = []
    if hook:
        hw = hook.upper().split()
        if len(hw) > 1:
            hw[-1] = f"{{\\c{key}&}}{hw[-1]}"
        mid = (len(hw) + 1) // 2
        txt = " ".join(hw[:mid]) + "\\N" + " ".join(hw[mid:]) if len(hw) > 3 else " ".join(hw)
        ev.append(("Hook", 0.0, hook_end, blur + "{\\fscx30\\fscy30\\alpha&HFF&\\t(0,150,\\fscx115\\fscy115"
                   "\\alpha&H00&)\\t(150,260,\\fscx100\\fscy100)\\fad(0,120)}" + txt))
    main = cuts[-2] if outro else total  # де закінчуються кадри з кліпів
    if clean(tx["name"]):
        ev.append(("Name", hook_end, main, "{\\fad(250,300)}" + clean(tx["name"]).upper()))
    if clean(tx["handle"]):
        ev.append(("Handle", 0.0, main, clean(tx["handle"])))
    end = main
    if outro:
        if clean(tx["cta"]):
            ev.append(("Hook", main, total, blur + "{\\pos(540,1330)}" + POP + up(clean(tx["cta"]))))
        if clean(tx["handle"]):
            ev.append(("Handle", main, total, "{\\pos(540,1480)\\fs64\\1a&H00&\\fad(400,0)}" + clean(tx["handle"])))
    elif clean(tx["cta"]):  # фінальний заклик — останні ~1.2+ с, починається на склейці
        end = max([c for c in cuts if hook_end < c <= total - 1.2] or [max(hook_end, total - 1.5)])
        ev.append(("Hook", end, total, blur + POP + up(clean(tx["cta"]))))

    lines = [up(ln) for ln in (clean(x) for x in tx["lines"]) if ln]
    if lines:
        rest = [c for c in cuts if hook_end <= c <= end]
        if len(lines) <= len(rest) - 1:  # рядок міняється рівно на склейці
            m = len(rest) - 1
            bounds = [rest[round(j * m / len(lines))] for j in range(len(lines) + 1)]
        else:
            bounds = [hook_end + j * (end - hook_end) / len(lines) for j in range(len(lines) + 1)]
        for ln, a, b in zip(lines, bounds, bounds[1:]):
            words = [(w.strip("*"), w.startswith("*") or w.endswith("*")) for w in ln.split()]
            if not tx["word_anim"]:
                ev.append(("Sub", a, b, blur + "{\\fscx80\\fscy80\\t(0,150,\\fscx100\\fscy100)}"
                           + words_markup(words, None, p["c"], key, p["anim"])))
                continue
            step = min(0.18, 0.5 * (b - a) / len(words))
            for i in range(len(words)):
                s, e = a + i * step, (a + (i + 1) * step if i + 1 < len(words) else b)
                ev.append(("Sub", s, e, blur + words_markup(words, i, p["c"], key, p["anim"])))

    o, bs = (acc if p["o"] == "A" else p["o"]), (3 if p["box"] else 1)
    al, mv = POSITIONS[tx["position"]]
    with open(path, "w", encoding="utf-8") as f:
        f.write(f"""[Script Info]
ScriptType: v4.00+
PlayResX: {PW}
PlayResY: {PH}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Hook,{font},{round(118 * k)},{p["c"]},{p["c"]},{o},{p["b"]},0,0,0,0,100,100,2,0,{bs},{p["ow"] + 2},{p["sh"] + 2},5,60,60,0,1
Style: Name,{font},{round(60 * k)},&H00000000,&H00000000,{acc},&H00000000,0,0,0,0,100,100,4,0,3,16,0,8,80,80,170,1
Style: Handle,{font},{round(44 * k)},&H50FFFFFF,&H50FFFFFF,&H90000000,&H00000000,0,0,0,0,100,100,2,0,1,3,0,8,80,80,280,1
Style: Sub,{font},{round(96 * k)},{p["c"]},{p["c"]},{o},{p["b"]},0,0,0,0,100,100,1,0,{bs},{p["ow"]},{p["sh"]},{al},80,80,{mv},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
""")
        for sty, a, b, txt in ev:
            f.write(f"Dialogue: 0,{ts(a)},{ts(b)},{sty},,0,0,0,,{txt}\n")


# ---------- відео ----------
def grade(o):
    """Ланцюжок кольору/ефектів для кадру."""
    f = [LOOKS[o["look"]]]
    c, s, b = (float(o[x]) for x in ("contrast", "saturation", "brightness"))
    if c or s or b:
        f.append(f"eq=contrast={1 + c / 100:.3f}:saturation={1 + s / 100:.3f}:brightness={b / 200:.3f}")
    if o["sharpen"]:
        f.append("unsharp=5:5:0.6")
    if o["vignette"]:
        f.append("vignette=PI/5")
    if o["grain"]:
        f.append("noise=alls=7:allf=t")
    return ",".join(x for x in f if x)


def logo_xy(o, W, H):
    """Позиція й ширина логотипа в куті (поза верхньою/нижньою панелями TikTok)."""
    lw, m, pos = round(W * float(o["logo_size"]) / 100) // 2 * 2, W // 25, LOGO_POS.index(o["logo_pos"])
    return (f"W-w-{m}" if pos in (0, 2) else str(m)), (str(round(H * 0.085)) if pos < 2 else f"{round(H * 0.72)}-h"), lw


def caption(text):
    """Готовий підпис до посту: хук, назва, опис без *зірочок*, хештеги (+ хештег з назви моделі)."""
    tx = {**DEFAULT_TEXT, **(text or {})}
    tags = clean(tx["hashtags"]).split()
    model = re.sub(r"[^\w]", "", clean(tx["name"]).lower())
    if model and "#" + model not in tags:
        tags.insert(0, "#" + model)
    parts = [clean(tx["hook"]), clean(tx["name"]),
             "\n".join(clean(x).replace("*", "") for x in tx["lines"] if clean(x)), " ".join(tags)]
    return "\n\n".join(p for p in parts if p) + "\n"


def prepare(tmp, style):
    """Шрифт кладемо поруч із subs.ass — відносні шляхи, бо «C:\\» ламає фільтр ass на Windows."""
    os.makedirs(os.path.join(tmp, "fonts"), exist_ok=True)
    shutil.copy(style["font"], os.path.join(tmp, "fonts"))


def render(clips, music, out, text=None, style=None, opts=None, progress=lambda msg, frac: None, cancel=None):
    o = {**DEFAULT_OPTS, **(opts or {})}
    style = {**DEFAULT_STYLE, **(style or {})}
    if not clips:
        raise ValueError("Додай або увімкни (☑) хоча б один кліп")
    if not music:
        raise ValueError("Обери музику")
    W, H = (540, 960) if o["draft"] else (1080, 1920)
    fps, speed, zoom, mstart = int(o["fps"]), float(o["speed"]), float(o["zoom"]) / 100, float(o["music_start"])
    punch, best = float(o["beat_punch"]) / 100, o["moments"] == MOMENTS[0]

    progress("Аналіз кліпів (шукаю зайві моменти)…", 0.0)
    with ThreadPoolExecutor(4) as ex:  # кліпи аналізуються паралельно
        srcs = list(ex.map(lambda c: Source(c, o["cut_freeze"]), clips))
    progress("Шукаю біти музики…", 0.05)
    mdur = duration(music)
    target = min(float(o["target"]), mdur - mstart - 0.5)
    olen = float(o["outro_len"]) if o["outro"] else 0.0
    target -= olen
    if target < 2:
        raise ValueError("Музика закоротка або старт музики завеликий")
    if o["beat_sync"]:
        b0, cuts = plan_cuts(beats(music, mstart, min(mdur - mstart, target + 10)), target, float(o["cut_len"]))
    else:
        b0, step = 0.0, float(o["cut_len"])
        cuts = [i * step for i in range(int(target / step) + 1)]
        cuts = cuts if len(cuts) >= 2 else [0.0, target]
    n = len(cuts) - 1  # відрізків з кліпів
    if olen:
        cuts = cuts + [cuts[-1] + olen]
    total = cuts[-1]

    order = []  # який кліп на якій склейці
    while len(order) < n:
        r = list(range(len(srcs)))
        if o["order"] == "Перемішати":
            random.shuffle(r)
        order += r
    enc = pick_encoder("CPU (x264)" if o["draft"] else o["encoder"])
    codec, qargs = ENCODERS[enc]
    qargs = ["-preset", "ultrafast", "-crf", "26"] if o["draft"] else qargs[QUALITY.index(o["quality"])]

    tmp = tempfile.mkdtemp(prefix="sneaker_")
    try:
        build_ass(os.path.join(tmp, "subs.ass"), cuts, text, style, outro=bool(olen))
        prepare(tmp, style)
        args, fc, look = [], [], grade(o)
        orig = float(o["orig_vol"]) > 0
        for i in range(n):
            d, src = cuts[i + 1] - cuts[i], srcs[order[i]]
            a, L = src.take(d * speed, best)
            args += (["-loop", "1", "-framerate", str(fps)] if src.image else ["-ss", f"{a:.3f}"]) + [
                "-t", f"{L:.3f}", "-i", os.path.abspath(src.path)]
            tr = o["transition"] if i else "Без"
            if tr == "Мікс":
                tr = ("Спалах", "Зум-ривок", "Глітч")[i % 3]
            z0, z1 = (1.0, 1.0 + zoom) if i % 2 == 0 else (1.0 + 1.5 * zoom, 1.0 + 0.5 * zoom)  # наїзд/від'їзд
            kick = (f"+{punch:.3f}*exp(-12*t)" if punch and i else "") + ("+0.3*exp(-22*t)" if tr == "Зум-ривок" else "")
            zf = (f"scale=w='trunc({W}*({z0}+{z1 - z0:.3f}*t/{d:.3f}{kick})/2)*2':h=-2:eval=frame:flags=bicubic,"
                  f"crop={W}:{H}," if zoom or kick else "")
            fx = {"Спалах": ",fade=t=in:st=0:d=0.12:color=white", "Затемнення": ",fade=t=in:st=0:d=0.15:color=black",
                  "Глітч": ",rgbashift=rh=-16:bh=16:enable='lt(t,0.1)',noise=alls=30:allf=t:enable='lt(t,0.1)'"
                  }.get(tr, "")
            head = f"[{i}:v]setpts=(PTS-STARTPTS)*{d / L:.4f},fps={fps},"
            if o["fit"] == FITS[1]:  # кадр цілком + розмита копія на фоні
                fc.append(f"{head}split[f{i}][g{i}]")
                fc.append(f"[g{i}]scale={W // 4}:{H // 4}:force_original_aspect_ratio=increase,crop={W // 4}:{H // 4},"
                          f"boxblur=12:2,scale={W}:{H},eq=brightness=-0.08[bg{i}]")
                fc.append(f"[f{i}]scale={W}:{H}:force_original_aspect_ratio=decrease:flags=lanczos[fg{i}]")
                head = f"[bg{i}][fg{i}]overlay=(W-w)/2:(H-h)/2,"
            else:
                head += f"scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},"
            fc.append(f"{head}{zf}setsar=1,{look + ',' if look else ''}"
                      f"tpad=stop_mode=clone:stop_duration=0.3,trim=duration={d:.3f}{fx}[v{i}]")
            if orig:
                # shortcut: оригінальний звук не сповільнюється разом зі slow-mo — для фону цього досить
                ain = f"[{i}:a]" if src.audio else "anullsrc=r=48000:cl=stereo,"
                fc.append(f"{ain}aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:{d:.3f},"
                          f"asetpts=PTS-STARTPTS[a{i}]")
        args += ["-ss", f"{mstart + b0:.3f}", "-i", os.path.abspath(music)]
        ni, logo = n + 1, os.path.abspath(o["logo"]) if o["logo"] else ""  # ni — номер наступного входу
        vs = "".join(f"[v{i}]" for i in range(n))
        if olen:  # кінцівка: фон + логотип, що «вистрибує», плавна поява
            fc.append(f"color=c={o['outro_bg']}:s={W}x{H}:r={fps}:d={olen:.3f},setsar=1[ob]")
            if logo:
                args += ["-loop", "1", "-framerate", str(fps), "-t", f"{olen:.3f}", "-i", logo]
                ow = round(W * 0.45) // 2 * 2
                fc.append(f"[{ni}:v]format=rgba,scale=w='trunc({ow}*min(1,0.55+0.45*t/0.3)/2)*2':h=-2:eval=frame[ol]")
                fc.append(f"[ob][ol]overlay=x=(W-w)/2:y=(H-h)/2-{H // 14}:eval=frame:shortest=1,setsar=1[ob2]")
                ni += 1
            else:
                fc.append("[ob]null[ob2]")
            fc.append(f"[ob2]fade=t=in:st=0:d=0.25,format=yuv420p[vo]")
            vs += "[vo]"
        fc.append(vs + f"concat=n={n + bool(olen)}:v=1:a=0[cv]")
        last = "[cv]"
        if o["progress_bar"]:
            fc.append(f"color=c=white@0.85:s={W}x{max(4, H // 240)}:r={fps}:d={total:.3f}[bar]")
            fc.append(f"[cv][bar]overlay=x='-w+w*t/{total:.3f}':y=0:eval=frame[pb]")
            last = "[pb]"
        if logo and o["logo_pos"] != LOGO_POS[4]:  # логотип у куті, поза зонами інтерфейсу TikTok
            args += ["-loop", "1", "-i", logo]
            x, y, lw = logo_xy(o, W, H)
            hide = f":enable='lt(t,{cuts[-2]:.3f})'" if olen else ""  # на кінцівці логотип і так великий
            fc.append(f"[{ni}:v]scale={lw}:-2,format=rgba,colorchannelmixer=aa=0.92[lg]")
            fc.append(f"{last}[lg]overlay=x={x}:y={y}:shortest=1{hide}[lo]")
            last = "[lo]"
        fc.append(f"{last}ass=subs.ass:fontsdir=fonts,format=yuv420p[ov]")
        fc.append(f"[{n}:a]atrim=0:{total:.3f},asetpts=PTS-STARTPTS,volume={float(o['music_vol']) / 100:.2f}[mu]")
        if orig:
            fc.append("".join(f"[a{i}]" for i in range(n)) + f"concat=n={n}:v=0:a=1,"
                      f"volume={float(o['orig_vol']) / 100:.2f}[og]")
            fc.append("[mu][og]amix=inputs=2:duration=first:normalize=0[mx]")
        fade = float(o["fade_out"])
        fc.append(f"[{'mx' if orig else 'mu'}]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,afade=t=in:d=0.1"
                  + (f",afade=t=out:st={max(0, total - fade):.3f}:d={fade:.2f}" if fade > 0 else "") + "[oa]")
        with open(os.path.join(tmp, "graph.txt"), "w", encoding="utf-8") as f:
            f.write(";\n".join(fc))

        progress(f"Рендер ({enc})…", 0.1)
        cmd = [ffmpeg_exe(), "-hide_banner", "-v", "error", "-y", *args, "-/filter_complex", "graph.txt",
               "-map", "[ov]", "-map", "[oa]", "-t", f"{total:.3f}", "-r", str(fps), "-c:v", codec, *qargs,
               "-profile:v", "high", "-pix_fmt", "yuv420p", "-maxrate", "25M", "-bufsize", "50M",
               "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-progress", "pipe:1", os.path.abspath(out)]
        p = subprocess.Popen(cmd, cwd=tmp, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                             errors="replace", creationflags=NOWIN)
        for line in p.stdout:
            if cancel is not None and cancel.is_set():
                p.kill()
                p.wait()
                raise RuntimeError("Скасовано")
            if line.startswith("out_time_us=") and line[12:].strip().isdigit():
                progress(f"Рендер ({enc})…", 0.1 + 0.9 * min(1.0, int(line[12:]) / 1e6 / total))
        err = p.stderr.read()
        if p.wait():
            raise RuntimeError("ffmpeg помилка:\n" + err[-1500:])
        base = os.path.splitext(os.path.abspath(out))[0]
        if o["cover"] and not o["draft"]:  # обкладинка — кадр, де хук уже «вистрілив»
            run(["-v", "error", "-y", "-ss", f"{min(0.9, total / 2):.2f}", "-i", os.path.abspath(out),
                 "-frames:v", "1", "-q:v", "2", base + "_cover.jpg"])
        if o["caption"] and not o["draft"]:
            with open(base + "_caption.txt", "w", encoding="utf-8") as f:
                f.write(caption(text))
        progress(f"Готово: {total:.1f} с, {n} склейок, {enc}", 1.0)
        return total, n
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def preview(png, clip=None, text=None, style=None, opts=None, w=250):
    """Три кадри поруч (хук · опис · фінальний заклик) з текстом і кольором — для попереднього перегляду."""
    o, style = {**DEFAULT_OPTS, **(opts or {})}, {**DEFAULT_STYLE, **(style or {})}
    tx = {**DEFAULT_TEXT, **(text or {})}
    lines = [ln for ln in tx["lines"] if clean(ln)][:1] or ["Приклад *тексту*"]
    tmp = tempfile.mkdtemp(prefix="sneaker_pv_")
    try:
        logo = os.path.abspath(o["logo"]) if o["logo"] and os.path.exists(o["logo"]) else ""
        build_ass(os.path.join(tmp, "subs.ass"), [0.0, 2.0, 4.0, 6.0], {**tx, "lines": lines}, style,
                  outro=bool(o["outro"]))
        prepare(tmp, style)
        if clip and clip.lower().endswith(IMAGE_EXT):
            src = ["-i", os.path.abspath(clip)]
        elif clip:
            src = ["-ss", f"{min(1.0, duration(clip) / 2):.2f}", "-i", os.path.abspath(clip)]
        else:
            src = ["-f", "lavfi", "-i", "color=c=0x2a2e38:s=1080x1920"]
        look = grade({**o, "grain": False})
        if o["fit"] == FITS[1]:
            base = ("[0:v]trim=end_frame=1,split[f][g];[g]scale=270:480:force_original_aspect_ratio=increase,"
                    "crop=270:480,boxblur=12:2,scale=1080:1920,eq=brightness=-0.08[bg];"
                    "[f]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,")
        else:
            base = "[0:v]trim=end_frame=1,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,"
        g = f"{base}setsar=1,{look + ',' if look else ''}loop=loop=180:size=1,setpts=N/30/TB[m];"
        last = "[m]"
        if logo:
            src += ["-i", logo]
            if o["logo_pos"] != LOGO_POS[4]:
                x, y, lw = logo_xy(o, 1080, 1920)
                g += f"[1:v]scale={lw}:-2,format=rgba[lg];{last}[lg]overlay=x={x}:y={y}" + (
                    ":enable='lt(t,4)'" if o["outro"] else "") + "[m2];"
                last = "[m2]"
        if o["outro"]:  # третій кадр — кінцівка
            g += f"color=c={o['outro_bg']}:s=1080x1920:r=30:d=6[ob];"
            if logo:
                g += "[1:v]scale=486:-2,format=rgba[ol];[ob][ol]overlay=(W-w)/2:(H-h)/2-137[ob2];"
                g += f"{last}[ob2]overlay=enable='gte(t,4)'[m3];"
            else:
                g += f"{last}[ob]overlay=enable='gte(t,4)'[m3];"
            last = "[m3]"
        g += (f"{last}ass=subs.ass:fontsdir=fonts,select='eq(n\\,30)+eq(n\\,105)+eq(n\\,170)',"
             f"scale={w}:{w * 16 // 9}:flags=lanczos,tile=3x1:padding=10:color=0x0f1115")
        r = run(["-v", "error", "-y", *src, "-filter_complex", g, "-frames:v", "1", os.path.abspath(png)], cwd=tmp)
        if r.returncode:
            raise RuntimeError(r.stderr[-800:])
        return png
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
