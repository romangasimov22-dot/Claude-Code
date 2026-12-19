"""Sneaker TikTok Editor — вікно програми. Запуск: python app.py"""
import json
import os
import subprocess
import sys
import tempfile
import threading
import tkinter as tk
from tkinter import colorchooser, filedialog, messagebox, ttk

import engine

try:  # перетягування файлів у вікно; без пакета програма просто працює без нього
    from tkinterdnd2 import DND_FILES, TkinterDnD
    BaseTk = TkinterDnD.Tk
except Exception:
    DND_FILES, BaseTk = None, tk.Tk

VIDEO_EXT = (".mp4", ".mov", ".m4v", ".avi", ".mkv", ".webm")
AUDIO_EXT = (".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac")
CLIP_EXT = VIDEO_EXT + engine.IMAGE_EXT
VIDEO = [("Відео і фото", " ".join("*" + e for e in CLIP_EXT)), ("Усі файли", "*.*")]
IMAGES = [("Зображення", "*.png *.jpg *.jpeg *.webp")]
AUDIO = [("Музика", " ".join("*" + e for e in AUDIO_EXT)), ("Усі файли", "*.*")]
PROJ = [("Проєкт Sneaker Editor", "*.sneaker.json")]
SETTINGS = os.path.join(os.path.expanduser("~"), ".sneaker_editor.json")
EXAMPLE = """Верх із *натуральної* шкіри
Підошва *Air* — легкі як хмара
Ідеально з *джинсами* і карго
Ціна: *4999 грн*"""

BG, CARD, FIELD, LINE = "#0e1014", "#171a20", "#22262f", "#2c313c"
FG, MUTED, ACC, ACC_HI = "#eef0f4", "#8b92a3", "#ff3b5c", "#ff6680"
UI = "Segoe UI" if os.name == "nt" else "DejaVu Sans"

# Шаблони: один клік — готовий стиль монтажу (усе можна підкрутити після)
TEMPLATES = {
    "Хайп — динамічно": dict(cut_len=0.5, beat_punch=8, zoom=10, transition="Мікс", look="Яскравий",
                             moments="Найдинамічніші", speed=1.0, vignette=False, grain=False,
                             preset="Класика", font="Unbounded Black", accent="#FFD133"),
    "Преміум — плавно": dict(cut_len=2.0, beat_punch=0, zoom=6, transition="Затемнення", look="Кіно",
                             moments="Найдинамічніші", speed=0.7, vignette=True, grain=False,
                             preset="Мінімал", font="Montserrat Black", accent="#E8C27A"),
    "Стрітвір": dict(cut_len=1.0, beat_punch=6, zoom=8, transition="Глітч", look="Холодний",
                     moments="Найдинамічніші", speed=1.0, vignette=False, grain=True,
                     preset="Стрітвір", font="Dela Gothic One", accent="#FFFFFF"),
    "Неонова ніч": dict(cut_len=1.0, beat_punch=5, zoom=8, transition="Спалах", look="Кіно",
                        moments="Найдинамічніші", speed=1.0, vignette=True, grain=False,
                        preset="Неон", font="Russo One", accent="#FF2D95"),
    "Мінімал": dict(cut_len=1.5, beat_punch=0, zoom=4, transition="Без", look="Натуральний",
                    moments="По порядку", speed=1.0, vignette=False, grain=False,
                    preset="Мінімал", font="Oswald", accent="#FFFFFF"),
}


def open_path(path):
    if os.name == "nt":
        os.startfile(path)
    else:
        subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", path])


class App(BaseTk):
    def __init__(self):
        super().__init__()
        self.title("Sneaker TikTok Editor")
        self.geometry("1360x880")
        self.minsize(1240, 800)
        self.configure(bg=BG)
        self.theme()
        self.fonts = engine.bundled_fonts()
        self.v = {}            # усі налаштування: ключ -> tk-змінна
        self.paths = {}        # рядок таблиці кліпів -> шлях
        self.off = set()       # рядки, які НЕ йдуть у монтаж (галочку знято)
        self.defaults = {}     # значення за замовчуванням — для «Скинути»
        self.busy, self.cancel, self.last_out = False, threading.Event(), None
        self.pv_job = self.pv_img = None

        self.header()
        body = ttk.Frame(self, style="Bg.TFrame", padding=(18, 4, 18, 0))
        body.pack(fill="both", expand=True)
        body.columnconfigure(0, weight=1, minsize=600)
        body.rowconfigure(0, weight=1)
        nb = ttk.Notebook(body)
        nb.grid(row=0, column=0, sticky="nsew")
        for title, build in (("Проєкт", self.tab_project), ("Монтаж", self.tab_edit), ("Колір", self.tab_color),
                             ("Текст", self.tab_text), ("Звук", self.tab_audio), ("Бренд", self.tab_brand),
                             ("Експорт", self.tab_export)):
            t = ttk.Frame(nb, padding=20)
            t.columnconfigure(1, weight=1, minsize=230)
            nb.add(t, text=title)
            build(t)
        self.side(body)
        self.footer()

        self.load(SETTINGS)
        for key in ("hook", "name", "handle", "cta", "position", "word_anim", "font", "preset", "accent", "size",
                    "look", "contrast", "saturation", "brightness", "sharpen", "vignette", "fit", "logo", "logo_pos",
                    "logo_size", "outro", "outro_bg"):
            self.v[key].trace_add("write", lambda *_: self.schedule_preview())
        self.desc.bind("<<Modified>>", self.on_desc)
        if DND_FILES:
            self.drop_target_register(DND_FILES)
            self.dnd_bind("<<Drop>>", lambda e: self.add_files(self.tk.splitlist(e.data)))
        self.protocol("WM_DELETE_WINDOW", self.close)
        self.schedule_preview()

    # ---------- вигляд ----------
    def theme(self):
        s = ttk.Style(self)
        s.theme_use("clam")
        s.configure(".", background=CARD, foreground=FG, fieldbackground=FIELD, bordercolor=LINE, lightcolor=FIELD,
                    darkcolor=FIELD, troughcolor=FIELD, focuscolor=CARD, selectbackground=ACC,
                    selectforeground="white", insertcolor=FG, font=(UI, 10))
        s.configure("Bg.TFrame", background=BG)
        s.configure("Bg.TLabel", background=BG)
        s.configure("Logo.TLabel", background=BG, font=(UI, 20, "bold"))
        s.configure("LogoAcc.TLabel", background=BG, foreground=ACC, font=(UI, 20, "bold"))
        s.configure("Sub.TLabel", background=BG, foreground=MUTED)
        s.configure("H.TLabel", font=(UI, 12, "bold"))
        s.configure("Muted.TLabel", foreground=MUTED, font=(UI, 9))
        s.configure("BgMuted.TLabel", background=BG, foreground=MUTED, font=(UI, 9))
        s.configure("TNotebook", background=BG, borderwidth=0, tabmargins=(0, 0, 0, 0))
        s.configure("TNotebook.Tab", background=BG, foreground=MUTED, padding=(18, 9), borderwidth=0,
                    font=(UI, 10, "bold"))
        s.map("TNotebook.Tab", background=[("selected", CARD)], foreground=[("selected", FG)],
              expand=[("selected", (0, 0, 0, 0))])
        s.configure("TButton", background=FIELD, foreground=FG, padding=(12, 6), borderwidth=0, relief="flat")
        s.map("TButton", background=[("disabled", CARD), ("active", LINE)], foreground=[("disabled", MUTED)])
        s.configure("Bg.TButton", background=CARD)
        s.map("Bg.TButton", background=[("active", FIELD)])
        s.configure("Accent.TButton", background=ACC, foreground="white", font=(UI, 11, "bold"), padding=(22, 10))
        s.map("Accent.TButton", background=[("active", ACC_HI), ("disabled", "#5a2a33")])
        s.configure("Ghost.TButton", background=BG, foreground=FG, padding=(14, 10))
        s.map("Ghost.TButton", background=[("active", CARD), ("disabled", BG)], foreground=[("disabled", "#4a505c")])
        s.configure("TCheckbutton", indicatorbackground=FIELD, indicatorforeground="white", indicatorrelief="flat",
                    indicatormargin=(0, 0, 8, 0))
        s.map("TCheckbutton", background=[("active", CARD)],
              indicatorbackground=[("selected", ACC), ("active", LINE)])
        s.configure("TCombobox", arrowcolor=FG, padding=(8, 5), arrowsize=14)
        s.map("TCombobox", fieldbackground=[("readonly", FIELD)], foreground=[("readonly", FG)],
              selectbackground=[("readonly", FIELD)], selectforeground=[("readonly", FG)])
        self.option_add("*TCombobox*Listbox.background", FIELD)
        self.option_add("*TCombobox*Listbox.foreground", FG)
        self.option_add("*TCombobox*Listbox.selectBackground", ACC)
        self.option_add("*TCombobox*Listbox.font", (UI, 10))
        s.configure("TEntry", padding=(8, 5))
        s.configure("Horizontal.TScale", background=ACC, troughcolor=LINE, lightcolor=ACC, darkcolor=ACC,
                    bordercolor=LINE, gripcount=0, sliderlength=16, sliderthickness=16, troughrelief="flat")
        s.map("Horizontal.TScale", background=[("active", ACC_HI)])
        s.configure("Horizontal.TProgressbar", background=ACC, troughcolor=CARD, lightcolor=ACC, darkcolor=ACC,
                    bordercolor=BG, thickness=6)
        s.configure("Treeview", background=FIELD, fieldbackground=FIELD, foreground=FG, rowheight=30, borderwidth=0)
        s.map("Treeview", background=[("selected", ACC)], foreground=[("selected", "white")])
        s.configure("Treeview.Heading", background=CARD, foreground=MUTED, borderwidth=0, font=(UI, 9, "bold"))
        s.map("Treeview.Heading", background=[("active", CARD)])

    def header(self):
        h = ttk.Frame(self, style="Bg.TFrame", padding=(18, 14, 18, 10))
        h.pack(fill="x")
        ttk.Label(h, text="SNEAKER", style="Logo.TLabel").pack(side="left")
        ttk.Label(h, text="EDITOR", style="LogoAcc.TLabel").pack(side="left", padx=(6, 14))
        ttk.Label(h, text="автомонтаж TikTok-оглядів", style="Sub.TLabel").pack(side="left", pady=(8, 0))
        for txt, cmd in (("Зберегти проєкт", self.save_project), ("Відкрити проєкт", self.open_project)):
            ttk.Button(h, text=txt, style="Ghost.TButton", command=cmd).pack(side="right", padx=2)
        ttk.Button(h, text="Скинути", style="Ghost.TButton", command=self.reset).pack(side="right", padx=2)
        self.tpl = tk.StringVar(value="обери стиль…")
        cb = ttk.Combobox(h, textvariable=self.tpl, values=list(TEMPLATES), state="readonly", width=20)
        cb.pack(side="right", padx=(6, 10))
        cb.bind("<<ComboboxSelected>>", lambda e: self.apply_template())
        ttk.Label(h, text="Шаблон", style="BgMuted.TLabel").pack(side="right")

    def side(self, body):
        sd = ttk.Frame(body, style="Bg.TFrame", padding=(18, 0, 0, 0))
        sd.grid(row=0, column=1, sticky="ns")
        card = ttk.Frame(sd, padding=16)
        card.pack(fill="both", expand=True)
        top = ttk.Frame(card)
        top.pack(fill="x")
        ttk.Label(top, text="Попередній перегляд", style="H.TLabel").pack(side="left")
        ttk.Button(top, text="↻", width=3, command=self.refresh_preview).pack(side="right")
        self.pv = tk.Label(card, bg=BG, width=620, height=355, bd=0)
        self.pv.pack(pady=(12, 6))
        legend = ttk.Frame(card)
        legend.pack(fill="x")
        for t in ("Хук", "Опис", "Фінал / кінцівка"):
            ttk.Label(legend, text=t, style="Muted.TLabel", anchor="center").pack(side="left", expand=True, fill="x")
        tip = ("Перетягни кліпи, музику чи шрифт .ttf прямо у вікно." if DND_FILES else
               "Додавай файли кнопками на вкладці «Проєкт».")
        ttk.Label(card, text=tip + "\nКадр для перегляду — виділений кліп (або перший).", style="Muted.TLabel",
                  justify="left").pack(anchor="w", pady=(14, 0))

    def footer(self):
        f = ttk.Frame(self, style="Bg.TFrame", padding=(18, 14))
        f.pack(fill="x")
        f.columnconfigure(0, weight=1)
        self.bar = ttk.Progressbar(f, maximum=1.0)
        self.bar.grid(row=0, column=0, sticky="ew", padx=(0, 16))
        self.status = ttk.Label(f, text="Додай кліпи й музику → обери шаблон → «Змонтувати».", style="BgMuted.TLabel")
        self.status.grid(row=1, column=0, sticky="w", pady=(6, 0))
        self.btn_folder = ttk.Button(f, text="Відкрити папку", style="Ghost.TButton",
                                     command=lambda: open_path(os.path.dirname(self.last_out)))
        self.btn_folder.grid(row=0, column=1, rowspan=2, padx=4)
        self.btn_folder.state(["disabled"])
        self.btn_draft = ttk.Button(f, text="⚡ Чернетка", style="Ghost.TButton", command=lambda: self.start(True))
        self.btn_draft.grid(row=0, column=2, rowspan=2, padx=4)
        self.btn_go = ttk.Button(f, text="▶  ЗМОНТУВАТИ", style="Accent.TButton", command=self.go)
        self.btn_go.grid(row=0, column=3, rowspan=2, padx=(4, 0))

    # ---------- конструктори полів ----------
    def var(self, key, default):
        cls = {bool: tk.BooleanVar, float: tk.DoubleVar, int: tk.DoubleVar}.get(type(default), tk.StringVar)
        self.v[key] = cls(value=default)
        self.defaults[key] = default
        return self.v[key]

    def section(self, t, r, title):
        ttk.Label(t, text=title, style="H.TLabel").grid(row=r, column=0, columnspan=3, sticky="w",
                                                        pady=(0 if r == 0 else 16, 6))

    def label(self, t, r, text, hint=None):
        ttk.Label(t, text=text).grid(row=r, column=0, sticky="w", pady=6, padx=(0, 18))
        if hint:
            ttk.Label(t, text=hint, style="Muted.TLabel").grid(row=r, column=2, sticky="w", padx=(14, 0))

    def combo(self, t, r, text, key, values, default, hint=None):
        self.label(t, r, text, hint)
        cb = ttk.Combobox(t, textvariable=self.var(key, default), values=list(values), state="readonly", width=22)
        cb.grid(row=r, column=1, sticky="w")
        return cb

    def slider(self, t, r, text, key, lo, hi, default, fmt="{:.0f}", hint=None):
        self.label(t, r, text, hint)
        f = ttk.Frame(t)
        f.grid(row=r, column=1, sticky="ew")
        v = self.var(key, default)
        val = ttk.Label(f, width=6, anchor="e")
        val.pack(side="right")
        step = {"0": 1, "1": 0.1, "2": 0.05}[fmt[fmt.index(".") + 1]]  # повзунок «клацає» по кроку
        ttk.Scale(f, from_=lo, to=hi, variable=v, length=220,
                  command=lambda x: v.set(round(round(float(x) / step) * step, 2))).pack(
            side="left", fill="x", expand=True)
        show = lambda *_: val.config(text=fmt.format(v.get()))
        v.trace_add("write", show)
        show()

    def check(self, t, r, text, key, default, hint=None):
        ttk.Checkbutton(t, text=text, variable=self.var(key, default)).grid(row=r, column=0, columnspan=2,
                                                                         sticky="w", pady=6)
        if hint:
            ttk.Label(t, text=hint, style="Muted.TLabel").grid(row=r, column=2, sticky="w", padx=(14, 0))

    def entry(self, t, r, text, key, default, hint=None):
        self.label(t, r, text, hint)
        ttk.Entry(t, textvariable=self.var(key, default)).grid(row=r, column=1, sticky="ew")

    # ---------- вкладки ----------
    def tab_project(self, t):
        self.section(t, 0, "Кліпи")
        self.summary = ttk.Label(t, style="Muted.TLabel")
        self.summary.grid(row=0, column=1, sticky="e")
        self.clips = ttk.Treeview(t, columns=("on", "n", "file", "dur"), show="headings", height=9)
        self.clips.tag_configure("off", foreground="#5b6170")
        for c, txt, w, anc in (("on", "✓", 36, "center"), ("n", "#", 36, "center"), ("file", "ФАЙЛ", 250, "w"),
                               ("dur", "ТРИВАЛІСТЬ", 100, "e")):
            self.clips.heading(c, text=txt, anchor=anc)
            self.clips.column(c, width=w, anchor=anc, stretch=c == "file")
        self.clips.grid(row=1, column=0, columnspan=2, sticky="nsew")
        self.clips.bind("<<TreeviewSelect>>", lambda e: self.schedule_preview())
        self.clips.bind("<Delete>", lambda e: self.del_clips())
        self.clips.bind("<space>", lambda e: self.toggle(self.clips.selection()))
        self.clips.bind("<Button-1>", self.on_click, add="+")
        self.clips.bind("<Double-1>", lambda e: [open_path(self.paths[i]) for i in self.clips.selection()])
        t.rowconfigure(1, weight=1)
        bf = ttk.Frame(t)
        bf.grid(row=1, column=2, sticky="n", padx=(14, 0))
        for txt, cmd in (("+ Додати", self.add_clips), ("▲ Вгору", lambda: self.move(-1)),
                         ("▼ Вниз", lambda: self.move(1)), ("Усі ✓", lambda: self.set_all(True)),
                         ("Жодного", lambda: self.set_all(False)), ("Видалити", self.del_clips),
                         ("Очистити", self.clear_clips)):
            ttk.Button(bf, text=txt, command=cmd, width=11).pack(pady=3, fill="x")

        self.section(t, 2, "Музика")
        ttk.Entry(t, textvariable=self.var("music", "")).grid(row=3, column=0, columnspan=2, sticky="ew")
        ttk.Button(t, text="Обрати…", width=11, command=self.pick_music).grid(row=3, column=2, padx=(14, 0))
        self.section(t, 4, "Зберегти як")
        ttk.Entry(t, textvariable=self.var("out", "")).grid(row=5, column=0, columnspan=2, sticky="ew")
        ttk.Button(t, text="Обрати…", width=11, command=self.pick_out).grid(row=5, column=2, padx=(14, 0))

    def tab_edit(self, t):
        d = engine.DEFAULT_OPTS
        self.section(t, 0, "Ритм")
        self.slider(t, 1, "Довжина відео, с", "target", 5, 60, d["target"], hint="TikTok любить 7–20 с")
        self.check(t, 2, "Склейки під біт музики", "beat_sync", d["beat_sync"], hint="ріже точно на удари")
        self.slider(t, 3, "Довжина кадру, с", "cut_len", 0.3, 3.0, d["cut_len"], "{:.1f}", hint="менше = динамічніше")
        self.slider(t, 4, "Удар на склейці, %", "beat_punch", 0, 15, d["beat_punch"], hint="зум-поштовх у такт")
        self.section(t, 5, "Кадри")
        self.combo(t, 6, "Які моменти брати", "moments", engine.MOMENTS, d["moments"], hint="за рухом у кадрі")
        self.check(t, 7, "Вирізати застиглі моменти", "cut_freeze", d["cut_freeze"])
        self.combo(t, 8, "Порядок кліпів", "order", ("Як у списку", "Перемішати"), d["order"])
        self.combo(t, 9, "Горизонтальні кліпи", "fit", engine.FITS, d["fit"], hint="фон = без обрізки")
        self.slider(t, 10, "Швидкість", "speed", 0.3, 1.5, d["speed"], "{:.2f}×", hint="<1 = slow-mo")
        self.slider(t, 11, "Наїзд камери, %", "zoom", 0, 20, d["zoom"], hint="0 = статично")
        self.combo(t, 12, "Перехід", "transition", engine.TRANSITIONS, d["transition"], hint="«Мікс» чергує ефекти")
        self.check(t, 13, "Смуга прогресу зверху", "progress_bar", d["progress_bar"], hint="утримує до кінця")

    def tab_color(self, t):
        d = engine.DEFAULT_OPTS
        self.section(t, 0, "Колір")
        self.combo(t, 1, "Лук", "look", engine.LOOKS, d["look"])
        self.slider(t, 2, "Контраст", "contrast", -50, 50, d["contrast"])
        self.slider(t, 3, "Насиченість", "saturation", -50, 50, d["saturation"])
        self.slider(t, 4, "Яскравість", "brightness", -50, 50, d["brightness"])
        ttk.Button(t, text="Скинути", command=lambda: [self.v[k].set(0) for k in
                                                       ("contrast", "saturation", "brightness")]).grid(
            row=5, column=1, sticky="w", pady=6)
        self.section(t, 6, "Ефекти")
        self.check(t, 7, "Різкість (деталі матеріалу)", "sharpen", d["sharpen"])
        self.check(t, 8, "Віньєтка (темні краї)", "vignette", d["vignette"])
        self.check(t, 9, "Плівкове зерно", "grain", d["grain"], hint="у перегляді не видно")

    def tab_text(self, t):
        ds, dt = engine.DEFAULT_STYLE, engine.DEFAULT_TEXT
        self.section(t, 0, "Що написати")
        self.entry(t, 1, "Хук (перші ~2 с)", "hook", "Ці кросівки забирають усю увагу")
        self.entry(t, 2, "Назва моделі", "name", "Nike Air Max 90")
        self.entry(t, 3, "Нік / водяний знак", "handle", "", hint="@sneaker.ua")
        self.entry(t, 4, "Фінальний заклик", "cta", "Зберігай, щоб не загубити", hint="останні ~1.5 с")
        ttk.Label(t, text="Опис — один рядок = один екран, *слово* = акцентний колір", style="Muted.TLabel").grid(
            row=5, column=0, columnspan=3, sticky="w", pady=(8, 4))
        self.desc = tk.Text(t, height=4, wrap="word", bg=FIELD, fg=FG, insertbackground=FG, bd=0,
                            highlightthickness=1, highlightbackground=LINE, highlightcolor=ACC,
                            font=(UI, 10), padx=10, pady=8)
        self.desc.insert("1.0", EXAMPLE)
        self.desc.grid(row=6, column=0, columnspan=3, sticky="nsew")
        t.rowconfigure(6, weight=1)

        self.section(t, 7, "Як виглядає")
        self.label(t, 8, "Шрифт")
        ff = ttk.Frame(t)
        ff.grid(row=8, column=1, columnspan=2, sticky="w")
        self.font_cb = ttk.Combobox(ff, textvariable=self.var("font", engine.font_family(ds["font"])),
                                    values=list(self.fonts), state="readonly", width=26)
        self.font_cb.pack(side="left")
        ttk.Button(ff, text="Свій шрифт…", command=self.add_font).pack(side="left", padx=8)
        self.combo(t, 9, "Стиль тексту", "preset", engine.PRESETS, ds["preset"])
        self.label(t, 10, "Колір акценту")
        self.var("accent", ds["accent"])
        self.acc_btn = tk.Button(t, width=8, bd=0, relief="flat", cursor="hand2", command=self.pick_accent)
        self.acc_btn.grid(row=10, column=1, sticky="w", ipady=2)
        paint = lambda *_: self.acc_btn.config(bg=self.v["accent"].get(), activebackground=self.v["accent"].get())
        self.v["accent"].trace_add("write", paint)
        paint()
        self.slider(t, 11, "Розмір", "size", 0.6, 1.5, ds["size"], "{:.2f}×")
        self.combo(t, 12, "Положення опису", "position", engine.POSITIONS, dt["position"])
        self.check(t, 13, "Поява по слову (інакше — весь рядок)", "word_anim", dt["word_anim"])

    def tab_audio(self, t):
        d = engine.DEFAULT_OPTS
        self.section(t, 0, "Музика")
        self.slider(t, 1, "Старт музики, с", "music_start", 0, 120, d["music_start"], "{:.1f}",
                    hint="почни одразу з дропу")
        self.slider(t, 2, "Гучність музики, %", "music_vol", 0, 150, d["music_vol"])
        self.slider(t, 3, "Затухання в кінці, с", "fade_out", 0, 4, d["fade_out"], "{:.1f}")
        self.section(t, 4, "Звук кліпів")
        self.slider(t, 5, "Оригінальний звук, %", "orig_vol", 0, 150, d["orig_vol"],
                    hint="шнурки, розпаковка; 0 = вимк.")
        ttk.Label(t, text="Гучність автоматично вирівнюється до стандарту TikTok (−14 LUFS).",
                  style="Muted.TLabel").grid(row=6, column=0, columnspan=3, sticky="w", pady=14)

    def tab_brand(self, t):
        d = engine.DEFAULT_OPTS
        self.section(t, 0, "Логотип")
        self.label(t, 1, "Файл PNG")
        lf = ttk.Frame(t)
        lf.grid(row=1, column=1, columnspan=2, sticky="ew")
        ttk.Button(lf, text="×", width=3, command=lambda: self.v["logo"].set("")).pack(side="right", padx=(6, 0))
        ttk.Button(lf, text="Обрати…", width=9, command=self.pick_logo).pack(side="right", padx=(6, 0))
        ttk.Entry(lf, textvariable=self.var("logo", d["logo"])).pack(side="left", fill="x", expand=True)
        self.combo(t, 2, "Логотип у кадрі", "logo_pos", engine.LOGO_POS, d["logo_pos"])
        self.slider(t, 3, "Розмір у кадрі, %", "logo_size", 8, 35, d["logo_size"], hint="% ширини")
        self.section(t, 4, "Кінцівка з логотипом")
        self.check(t, 5, "Додати кінцівку", "outro", d["outro"], hint="лого + заклик + нік")
        self.slider(t, 6, "Тривалість, с", "outro_len", 1, 4, d["outro_len"], "{:.1f}", hint="входить у довжину відео")
        self.label(t, 7, "Колір фону")
        self.var("outro_bg", d["outro_bg"])
        self.bg_btn = tk.Button(t, width=8, bd=0, relief="flat", cursor="hand2",
                                command=lambda: self.pick_color("outro_bg", "Колір фону кінцівки"))
        self.bg_btn.grid(row=7, column=1, sticky="w", ipady=2)
        paint = lambda *_: self.bg_btn.config(bg=self.v["outro_bg"].get(), activebackground=self.v["outro_bg"].get())
        self.v["outro_bg"].trace_add("write", paint)
        paint()
        ttk.Label(t, text="Логотип для кінцівки береться з поля вище. Заклик і нік — з вкладки «Текст».\n"
                          "Без логотипа кінцівка покаже лише заклик і нік на кольоровому фоні.",
                  style="Muted.TLabel", justify="left").grid(row=8, column=0, columnspan=3, sticky="w", pady=14)

    def tab_export(self, t):
        d = engine.DEFAULT_OPTS
        self.section(t, 0, "Файл")
        self.combo(t, 1, "Кадрів за секунду", "fps", ("30", "60"), str(d["fps"]), hint="60 = плавніше")
        self.combo(t, 2, "Якість", "quality", engine.QUALITY, d["quality"])
        self.combo(t, 3, "Кодування", "encoder", ["Авто", *engine.ENCODERS], d["encoder"],
                   hint="Авто = відеокарта")
        self.section(t, 8, "Публікація")
        self.check(t, 9, "Зберегти обкладинку (JPG)", "cover", d["cover"], hint="кадр з хуком")
        self.check(t, 10, "Зберегти підпис з хештегами (TXT)", "caption", d["caption"], hint="скопіюй у пост")
        self.entry(t, 11, "Хештеги", "hashtags", engine.DEFAULT_TEXT["hashtags"])
        self.slider(t, 12, "Кількість варіантів", "variants", 1, 5, 1, hint="для A/B-тесту")
        ttk.Label(t, text="1080×1920 (9:16) · H.264 · AAC 192k — формат, який рекомендує TikTok.\n"
                          "«Чернетка» — 540×960 за кілька секунд, щоб перевірити монтаж перед фіналом.",
                  style="Muted.TLabel", justify="left").grid(row=13, column=0, columnspan=3, sticky="w", pady=14)

    # ---------- файли ----------
    def add_files(self, paths):
        """Додає будь-що: відео — у кліпи, аудіо — у музику, .ttf/.otf — у шрифти."""
        for p in paths:
            ext = os.path.splitext(p)[1].lower()
            if ext in CLIP_EXT:
                self.add_clip(p)
            elif ext in AUDIO_EXT:
                self.v["music"].set(p)
            elif ext in (".ttf", ".otf"):
                self.add_font(p)
        if not self.v["out"].get() and self.paths:
            first = self.paths[self.clips.get_children()[0]]
            self.v["out"].set(os.path.join(os.path.dirname(first), "tiktok_montage.mp4"))
        self.schedule_preview()

    def add_clip(self, p):
        try:
            dur = "фото" if p.lower().endswith(engine.IMAGE_EXT) else f"{engine.duration(p):.1f} с"
        except ValueError:
            return self.status.config(text=f"Не вдалося прочитати: {os.path.basename(p)}")
        iid = self.clips.insert("", "end", values=("☑", "", os.path.basename(p), dur))
        self.paths[iid] = p
        self.renumber()
        return iid

    def renumber(self):
        """Номери, галочки й підсумок «вибрано X з Y» над таблицею."""
        rows, secs = self.clips.get_children(), 0.0
        for i, iid in enumerate(rows, 1):
            off = iid in self.off
            self.clips.item(iid, tags=("off",) if off else ())
            self.clips.set(iid, "on", "☐" if off else "☑")
            self.clips.set(iid, "n", i)
            dur = self.clips.set(iid, "dur")
            if not off and dur.endswith(" с"):
                secs += float(dur[:-2])
        on = len(rows) - len(self.off)
        self.summary.config(text=f"у монтаж: {on} з {len(rows)} · {secs:.0f} с відео" if rows
                            else "клацни ☑, щоб увімкнути / вимкнути кліп")

    def toggle(self, iids):
        for iid in iids:
            self.off.symmetric_difference_update({iid})
        self.renumber()

    def set_all(self, on):
        self.off = set() if on else set(self.clips.get_children())
        self.renumber()

    def on_click(self, e):
        if self.clips.identify_column(e.x) == "#1" and self.clips.identify_region(e.x, e.y) == "cell":
            self.toggle([self.clips.identify_row(e.y)])
            return "break"

    def add_clips(self):
        self.add_files(filedialog.askopenfilenames(title="Кліпи", filetypes=VIDEO))

    def del_clips(self):
        for iid in self.clips.selection():
            self.clips.delete(iid)
            self.paths.pop(iid)
            self.off.discard(iid)
        self.renumber()

    def clear_clips(self):
        self.clips.delete(*self.clips.get_children())
        self.paths.clear()
        self.off.clear()
        self.renumber()

    def move(self, d):
        for iid in (self.clips.selection() if d < 0 else reversed(self.clips.selection())):
            self.clips.move(iid, "", max(0, self.clips.index(iid) + d))
        self.renumber()

    def clip_list(self, all_rows=False):
        return [self.paths[i] for i in self.clips.get_children() if all_rows or i not in self.off]

    def pick_logo(self):
        p = filedialog.askopenfilename(title="Логотип", filetypes=IMAGES)
        if p:
            self.v["logo"].set(p)

    def pick_music(self):
        p = filedialog.askopenfilename(title="Музика", filetypes=AUDIO)
        if p:
            self.v["music"].set(p)

    def pick_out(self):
        p = filedialog.asksaveasfilename(title="Зберегти як", defaultextension=".mp4", filetypes=[("MP4", "*.mp4")])
        if p:
            self.v["out"].set(p)

    def add_font(self, path=None):
        path = path or filedialog.askopenfilename(title="Шрифт", filetypes=[("Шрифти", "*.ttf *.otf")])
        if not path:
            return
        try:
            name = engine.font_family(path)
        except (OSError, ValueError) as e:
            return messagebox.showerror("Шрифт", str(e))
        self.fonts[name] = path
        self.font_cb.config(values=list(self.fonts))
        self.v["font"].set(name)

    def pick_accent(self):
        self.pick_color("accent", "Колір акценту")

    def pick_color(self, key, title):
        c = colorchooser.askcolor(self.v[key].get(), title=title)[1]
        if c:
            self.v[key].set(c.upper())

    def reset(self):
        """Повертає налаштування монтажу до стандартних; тексти, файли й кліпи не чіпає."""
        keep = {"music", "out", "logo", "hook", "name", "handle", "cta", "hashtags"}
        for k, val in self.defaults.items():
            if k not in keep:
                self.v[k].set(val)
        self.status.config(text="Налаштування скинуто до стандартних.")

    def apply_template(self):
        for k, val in TEMPLATES[self.tpl.get()].items():
            if k != "font" or val in self.fonts:
                self.v[k].set(val)
        self.status.config(text=f"Шаблон «{self.tpl.get()}» застосовано — можна підкрутити під себе.")

    def on_desc(self, _):
        if self.desc.edit_modified():
            self.desc.edit_modified(False)
            self.schedule_preview()

    # ---------- збір налаштувань ----------
    def gather(self):
        g = {k: v.get() for k, v in self.v.items()}
        text = dict(hook=g["hook"], name=g["name"], handle=g["handle"], cta=g["cta"], position=g["position"],
                    word_anim=g["word_anim"], lines=self.desc.get("1.0", "end").splitlines(),
                    hashtags=g["hashtags"])
        style = dict(font=self.fonts.get(g["font"], engine.DEFAULT_STYLE["font"]), preset=g["preset"],
                     accent=g["accent"], size=g["size"])
        opts = {k: g[k] for k in engine.DEFAULT_OPTS if k in g}
        opts["fps"] = int(g["fps"])
        return text, style, opts

    # ---------- перегляд ----------
    def schedule_preview(self):
        if self.pv_job:
            self.after_cancel(self.pv_job)
        self.pv_job = self.after(450, self.refresh_preview)

    def refresh_preview(self):
        self.pv_job = None
        text, style, opts = self.gather()
        sel = self.clips.selection() or self.clips.get_children()[:1]
        clip = self.paths[sel[0]] if sel else None
        png = os.path.join(tempfile.gettempdir(), "sneaker_preview.png")

        def work():
            try:
                engine.preview(png, clip, text, style, opts, w=200)
                self.after(0, lambda: self.show_preview(png))
            except Exception as e:
                msg = str(e)
                self.after(0, lambda: self.status.config(text="Перегляд: " + msg[-200:]))
        threading.Thread(target=work, daemon=True).start()

    def show_preview(self, png):
        self.pv_img = tk.PhotoImage(file=png)
        self.pv.config(image=self.pv_img, width=self.pv_img.width(), height=self.pv_img.height())

    # ---------- рендер ----------
    def go(self):
        if self.busy:
            self.cancel.set()
            self.status.config(text="Скасовую…")
        else:
            self.start(False)

    def start(self, draft):
        if self.busy:
            return
        text, style, opts = self.gather()
        out = os.path.join(tempfile.gettempdir(), "sneaker_draft.mp4") if draft else self.v["out"].get().strip()
        if not out:
            return messagebox.showerror("Помилка", "Обери, куди зберегти відео (вкладка «Проєкт»)")
        opts["draft"] = draft
        self.busy = True
        self.cancel.clear()
        self.btn_draft.state(["disabled"])
        self.btn_go.config(text="■  СКАСУВАТИ")
        args = (self.clip_list(), self.v["music"].get().strip(), out, text, style, opts)
        threading.Thread(target=self.work, args=(args, draft), daemon=True).start()

    def work(self, args, draft):
        def progress(msg, frac):
            self.after(0, lambda: (self.status.config(text=msg), self.bar.config(value=frac)))
        try:
            clips, music, out, text, style, opts = args
            k = 1 if draft else round(self.v["variants"].get())
            outs = [out] if k == 1 else [f"{os.path.splitext(out)[0]}_v{i + 1}.mp4" for i in range(k)]
            for i, o in enumerate(outs):  # варіанти: інший порядок кадрів
                prog = progress if k == 1 else (lambda m, f, i=i: progress(f"Варіант {i + 1}/{k}: {m}", (i + f) / k))
                engine.render(clips, music, o, text, style, {**opts, "order": "Перемішати"} if i else opts,
                              progress=prog, cancel=self.cancel)
            if draft:
                self.after(0, lambda: open_path(out))
            else:
                self.last_out = outs[0]
                names = "\n".join(outs)
                self.after(0, lambda: (self.btn_folder.state(["!disabled"]),
                                       messagebox.showinfo("Готово", f"Збережено:\n{names}")))
        except Exception as e:
            msg = str(e)
            if msg == "Скасовано":
                self.after(0, lambda: (self.status.config(text="Скасовано"), self.bar.config(value=0)))
            else:
                self.after(0, lambda: (self.status.config(text="Помилка"), messagebox.showerror("Помилка", msg)))
        finally:
            def done():
                self.busy = False
                self.btn_draft.state(["!disabled"])
                self.btn_go.config(text="▶  ЗМОНТУВАТИ")
            self.after(0, done)

    # ---------- проєкти й налаштування ----------
    def snapshot(self):
        bundled = engine.bundled_fonts()
        clips = [[self.paths[i], i not in self.off] for i in self.clips.get_children()]
        return dict(vars={k: v.get() for k, v in self.v.items()}, clips=clips,
                    desc=self.desc.get("1.0", "end-1c"),
                    custom_fonts={k: p for k, p in self.fonts.items() if k not in bundled})

    def load(self, path):
        try:
            with open(path, encoding="utf-8") as f:
                s = json.load(f)
        except (OSError, ValueError):
            return False
        for p in s.get("custom_fonts", {}).values():
            if os.path.exists(p):
                self.add_font(p)
        for k, val in s.get("vars", {}).items():
            if k in self.v:
                try:
                    self.v[k].set(val)
                except tk.TclError:
                    pass
        if self.v["font"].get() not in self.fonts:
            self.v["font"].set(engine.font_family(engine.DEFAULT_STYLE["font"]))
        self.clear_clips()
        for c in s.get("clips", []):
            path, on = (c, True) if isinstance(c, str) else c  # старі проєкти — просто список шляхів
            if os.path.exists(path):
                iid = self.add_clip(path)
                if iid and not on:
                    self.toggle([iid])
        if "desc" in s:
            self.desc.delete("1.0", "end")
            self.desc.insert("1.0", s["desc"])
        return True

    def save_project(self):
        p = filedialog.asksaveasfilename(title="Зберегти проєкт", defaultextension=".sneaker.json", filetypes=PROJ)
        if p:
            with open(p, "w", encoding="utf-8") as f:
                json.dump(self.snapshot(), f, ensure_ascii=False, indent=1)
            self.status.config(text=f"Проєкт збережено: {os.path.basename(p)}")

    def open_project(self):
        p = filedialog.askopenfilename(title="Відкрити проєкт", filetypes=PROJ)
        if p and not self.load(p):
            messagebox.showerror("Проєкт", "Не вдалося відкрити файл проєкту")
        self.schedule_preview()

    def close(self):
        self.cancel.set()
        try:
            with open(SETTINGS, "w", encoding="utf-8") as f:
                json.dump(self.snapshot(), f, ensure_ascii=False, indent=1)
        except OSError:
            pass
        self.destroy()


if __name__ == "__main__":
    App().mainloop()
