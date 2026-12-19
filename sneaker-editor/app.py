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

VIDEO = [("Відео", "*.mp4 *.mov *.m4v *.avi *.mkv *.webm"), ("Усі файли", "*.*")]
AUDIO = [("Музика", "*.mp3 *.wav *.m4a *.aac *.ogg *.flac"), ("Усі файли", "*.*")]
FONTF = [("Шрифти", "*.ttf *.otf")]
SETTINGS = os.path.join(os.path.expanduser("~"), ".sneaker_editor.json")
EXAMPLE = """Верх із *натуральної* шкіри
Підошва *Air* — легкі як хмара
Ідеально з *джинсами* і карго
Ціна: *4999 грн*
*Зберігай*, щоб не загубити"""
BG, PANEL, FG, MUTED, ACC = "#15171c", "#1f2229", "#ECEEF2", "#8a90a0", "#FF3B5C"


def open_file(path):
    if os.name == "nt":
        os.startfile(path)
    else:
        subprocess.Popen(["xdg-open" if sys.platform != "darwin" else "open", path])


class App(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("Sneaker TikTok Editor")
        self.geometry("1320x860")
        self.minsize(1200, 760)
        self.configure(bg=BG)
        self.theme()
        self.fonts = engine.bundled_fonts()
        self.busy = False
        self.v = {}  # усі налаштування: ключ -> tk-змінна
        self.pv_job = None
        self.pv_img = None

        body = ttk.Frame(self, padding=(14, 14, 14, 0))
        body.pack(fill="both", expand=True)
        body.columnconfigure(0, weight=1)
        body.rowconfigure(0, weight=1)
        nb = ttk.Notebook(body)
        nb.grid(row=0, column=0, sticky="nsew")
        for title, build in (("  Проєкт  ", self.tab_project), ("  Монтаж  ", self.tab_edit),
                             ("  Колір  ", self.tab_color), ("  Текст  ", self.tab_text),
                             ("  Звук  ", self.tab_audio), ("  Експорт  ", self.tab_export)):
            t = ttk.Frame(nb, padding=16)
            t.columnconfigure(1, weight=1)
            nb.add(t, text=title)
            build(t)

        side = ttk.Frame(body, padding=(14, 0, 0, 0))
        side.grid(row=0, column=1, sticky="ns")
        ttk.Label(side, text="Попередній перегляд", style="H.TLabel").pack(anchor="w")
        ttk.Label(side, text="хук  ·  опис (кадр з 1-го кліпу)", style="Muted.TLabel").pack(anchor="w")
        self.pv = tk.Label(side, bg=PANEL, width=540, height=480, bd=0)
        self.pv.pack(pady=8)
        ttk.Button(side, text="↻ Оновити", command=self.refresh_preview).pack(anchor="e")

        foot = ttk.Frame(self, padding=14)
        foot.pack(fill="x")
        foot.columnconfigure(0, weight=1)
        self.bar = ttk.Progressbar(foot, maximum=1.0)
        self.bar.grid(row=0, column=0, sticky="ew", padx=(0, 12))
        self.btn_draft = ttk.Button(foot, text="⚡ Швидка чернетка", command=lambda: self.start(True))
        self.btn_draft.grid(row=0, column=1, padx=4, ipady=6)
        self.btn_go = ttk.Button(foot, text="🎬  ЗМОНТУВАТИ", style="Accent.TButton", command=lambda: self.start(False))
        self.btn_go.grid(row=0, column=2, padx=4, ipady=6, ipadx=12)
        self.status = ttk.Label(foot, text="Додай кліпи й музику → налаштуй → «Змонтувати».", style="Muted.TLabel")
        self.status.grid(row=1, column=0, columnspan=3, sticky="w", pady=(6, 0))

        self.load()
        for key in ("hook", "name", "handle", "position", "word_anim", "font", "preset", "accent", "size", "look",
                    "contrast", "saturation", "brightness", "sharpen", "vignette"):
            self.v[key].trace_add("write", lambda *_: self.schedule_preview())
        self.desc.bind("<<Modified>>", self.on_desc)
        self.protocol("WM_DELETE_WINDOW", self.close)
        self.schedule_preview()

    # ---------- вигляд ----------
    def theme(self):
        s = ttk.Style(self)
        s.theme_use("clam")
        s.configure(".", background=BG, foreground=FG, fieldbackground=PANEL, bordercolor="#2b2f38",
                    lightcolor=PANEL, darkcolor=PANEL, troughcolor=PANEL, focuscolor=ACC,
                    selectbackground=ACC, selectforeground="white", font=("Segoe UI", 10))
        s.configure("TNotebook", background=BG, borderwidth=0)
        s.configure("TNotebook.Tab", background=BG, foreground=MUTED, padding=(10, 6), borderwidth=0)
        s.map("TNotebook.Tab", background=[("selected", PANEL)], foreground=[("selected", FG)])
        s.configure("TFrame", background=BG)
        s.configure("TButton", background=PANEL, foreground=FG, padding=(10, 4), borderwidth=0)
        s.map("TButton", background=[("active", "#2b2f38"), ("disabled", BG)], foreground=[("disabled", MUTED)])
        s.configure("Accent.TButton", background=ACC, foreground="white", font=("Segoe UI", 11, "bold"))
        s.map("Accent.TButton", background=[("active", "#ff5c77"), ("disabled", "#5a2a33")])
        s.configure("H.TLabel", font=("Segoe UI", 11, "bold"))
        s.configure("Muted.TLabel", foreground=MUTED)
        s.configure("TCheckbutton", background=BG, foreground=FG)
        s.map("TCheckbutton", background=[("active", BG)])
        s.configure("TCombobox", arrowcolor=FG, foreground=FG)
        s.map("TCombobox", fieldbackground=[("readonly", PANEL)], foreground=[("readonly", FG)])
        self.option_add("*TCombobox*Listbox.background", PANEL)
        self.option_add("*TCombobox*Listbox.foreground", FG)
        s.configure("TEntry", foreground=FG, insertcolor=FG)
        s.configure("Horizontal.TProgressbar", background=ACC)
        s.configure("Horizontal.TScale", background=ACC)

    # ---------- конструктори полів ----------
    def var(self, key, default):
        cls = {bool: tk.BooleanVar, float: tk.DoubleVar, int: tk.DoubleVar}.get(type(default), tk.StringVar)
        self.v[key] = cls(value=default)
        return self.v[key]

    def label(self, t, r, text, hint=None):
        ttk.Label(t, text=text).grid(row=r, column=0, sticky="w", pady=5, padx=(0, 14))
        if hint:
            ttk.Label(t, text=hint, style="Muted.TLabel").grid(row=r, column=2, sticky="w", padx=(10, 0))

    def combo(self, t, r, text, key, values, default, hint=None):
        self.label(t, r, text, hint)
        ttk.Combobox(t, textvariable=self.var(key, default), values=list(values), state="readonly",
                     width=24).grid(row=r, column=1, sticky="w")

    def slider(self, t, r, text, key, lo, hi, default, fmt="{:.0f}", hint=None):
        self.label(t, r, text, hint)
        f = ttk.Frame(t)
        f.grid(row=r, column=1, sticky="ew")
        v = self.var(key, default)
        val = ttk.Label(f, width=6)
        val.pack(side="right")
        ttk.Scale(f, from_=lo, to=hi, variable=v, length=240).pack(side="left", fill="x", expand=True)
        show = lambda *_: val.config(text=fmt.format(v.get()))
        v.trace_add("write", show)
        show()

    def check(self, t, r, text, key, default, hint=None):
        ttk.Checkbutton(t, text=text, variable=self.var(key, default)).grid(row=r, column=0, columnspan=2,
                                                                         sticky="w", pady=4)
        if hint:
            ttk.Label(t, text=hint, style="Muted.TLabel").grid(row=r, column=2, sticky="w", padx=(10, 0))

    def entry(self, t, r, text, key, default, hint=None):
        self.label(t, r, text, hint)
        ttk.Entry(t, textvariable=self.var(key, default)).grid(row=r, column=1, sticky="ew")

    # ---------- вкладки ----------
    def tab_project(self, t):
        ttk.Label(t, text="Кліпи (порядок у списку = порядок у відео)", style="H.TLabel").grid(
            row=0, column=0, columnspan=3, sticky="w")
        self.clips = tk.Listbox(t, height=10, selectmode="extended", bg=PANEL, fg=FG, bd=0, highlightthickness=0,
                                selectbackground=ACC, activestyle="none")
        self.clips.grid(row=1, column=0, columnspan=2, sticky="nsew", pady=6)
        t.rowconfigure(1, weight=1)
        bf = ttk.Frame(t)
        bf.grid(row=1, column=2, sticky="n", padx=(10, 0), pady=6)
        for txt, cmd in (("+ Додати…", self.add_clips), ("Видалити", self.del_clips),
                         ("▲ Вгору", lambda: self.move(-1)), ("▼ Вниз", lambda: self.move(1)),
                         ("Очистити", lambda: self.clips.delete(0, "end"))):
            ttk.Button(bf, text=txt, command=cmd, width=12).pack(pady=2, fill="x")
        self.clips.bind("<<ListboxSelect>>", lambda e: self.schedule_preview())

        ttk.Label(t, text="Музика", style="H.TLabel").grid(row=2, column=0, sticky="w", pady=(14, 0))
        ttk.Entry(t, textvariable=self.var("music", "")).grid(row=3, column=0, columnspan=2, sticky="ew")
        ttk.Button(t, text="Обрати…", width=12, command=self.pick_music).grid(row=3, column=2, padx=(10, 0))
        ttk.Label(t, text="Зберегти як", style="H.TLabel").grid(row=4, column=0, sticky="w", pady=(14, 0))
        ttk.Entry(t, textvariable=self.var("out", "")).grid(row=5, column=0, columnspan=2, sticky="ew")
        ttk.Button(t, text="Обрати…", width=12, command=self.pick_out).grid(row=5, column=2, padx=(10, 0))

    def tab_edit(self, t):
        d = engine.DEFAULT_OPTS
        self.slider(t, 0, "Довжина відео, с", "target", 5, 60, d["target"], hint="TikTok любить 7–20 с")
        self.check(t, 1, "Склейки під біт музики", "beat_sync", d["beat_sync"], hint="ріже точно на удари")
        self.slider(t, 2, "Довжина кадру, с", "cut_len", 0.3, 3.0, d["cut_len"], "{:.1f}",
                    hint="менше = динамічніше")
        self.check(t, 3, "Вирізати зайве (застиглі моменти)", "cut_freeze", d["cut_freeze"])
        self.combo(t, 4, "Порядок кліпів", "order", ("Як у списку", "Перемішати"), d["order"])
        self.slider(t, 5, "Швидкість кліпів", "speed", 0.3, 1.5, d["speed"], "{:.2f}×", hint="<1 = slow-mo")
        self.slider(t, 6, "Наїзд камери, %", "zoom", 0, 20, d["zoom"], hint="0 = статично")
        self.combo(t, 7, "Перехід між кадрами", "transition", engine.TRANSITIONS, d["transition"])
        self.check(t, 8, "Смуга прогресу зверху", "progress_bar", d["progress_bar"],
                   hint="глядач досиджує до кінця")

    def tab_color(self, t):
        d = engine.DEFAULT_OPTS
        self.combo(t, 0, "Стиль кольору (лук)", "look", engine.LOOKS, d["look"])
        self.slider(t, 1, "Контраст", "contrast", -50, 50, d["contrast"])
        self.slider(t, 2, "Насиченість", "saturation", -50, 50, d["saturation"])
        self.slider(t, 3, "Яскравість", "brightness", -50, 50, d["brightness"])
        self.check(t, 4, "Різкість (деталі матеріалу)", "sharpen", d["sharpen"])
        self.check(t, 5, "Віньєтка (затемнення країв)", "vignette", d["vignette"])
        self.check(t, 6, "Плівкове зерно", "grain", d["grain"], hint="у прев'ю не видно")
        ttk.Button(t, text="Скинути колір", command=lambda: [self.v[k].set(0) for k in
                                                             ("contrast", "saturation", "brightness")]).grid(
            row=7, column=1, sticky="w", pady=10)

    def tab_text(self, t):
        ds, dt = engine.DEFAULT_STYLE, engine.DEFAULT_TEXT
        self.entry(t, 0, "Хук (перші ~2 с)", "hook", "Ці кросівки забирають усю увагу")
        self.entry(t, 1, "Назва моделі", "name", "Nike Air Max 90")
        self.entry(t, 2, "Нік / водяний знак", "handle", "", hint="напр. @sneaker.ua")
        ttk.Label(t, text="Опис: один рядок = один екран, *слово* = акцентний колір").grid(
            row=3, column=0, columnspan=3, sticky="w", pady=(10, 2))
        self.desc = tk.Text(t, height=6, wrap="word", bg=PANEL, fg=FG, insertbackground=FG, bd=0,
                            font=("Segoe UI", 10), padx=8, pady=6)
        self.desc.insert("1.0", EXAMPLE)
        self.desc.grid(row=4, column=0, columnspan=3, sticky="nsew")
        t.rowconfigure(4, weight=1)

        self.label(t, 5, "Шрифт")
        ff = ttk.Frame(t)
        ff.grid(row=5, column=1, columnspan=2, sticky="w", pady=(8, 0))
        self.font_cb = ttk.Combobox(ff, textvariable=self.var("font", engine.font_family(ds["font"])),
                                    values=list(self.fonts), state="readonly", width=24)
        self.font_cb.pack(side="left")
        ttk.Button(ff, text="Свій шрифт…", command=self.add_font).pack(side="left", padx=8)
        self.combo(t, 6, "Стиль тексту", "preset", engine.PRESETS, ds["preset"])
        self.label(t, 7, "Колір акценту")
        self.var("accent", ds["accent"])
        self.acc_btn = tk.Button(t, text="  ", width=6, bd=0, command=self.pick_accent, relief="flat")
        self.acc_btn.grid(row=7, column=1, sticky="w")
        self.v["accent"].trace_add("write", lambda *_: self.acc_btn.config(bg=self.v["accent"].get(),
                                                                           activebackground=self.v["accent"].get()))
        self.acc_btn.config(bg=ds["accent"], activebackground=ds["accent"])
        self.slider(t, 8, "Розмір тексту", "size", 0.6, 1.5, ds["size"], "{:.2f}×")
        self.combo(t, 9, "Положення опису", "position", engine.POSITIONS, dt["position"])
        self.check(t, 10, "Поява по слову (інакше — весь рядок)", "word_anim", dt["word_anim"])

    def tab_audio(self, t):
        d = engine.DEFAULT_OPTS
        self.slider(t, 0, "Старт музики, с", "music_start", 0, 120, d["music_start"], "{:.1f}",
                    hint="пропусти тихий вступ — почни з дропу")
        self.slider(t, 1, "Гучність музики, %", "music_vol", 0, 150, d["music_vol"])
        self.slider(t, 2, "Оригінальний звук, %", "orig_vol", 0, 150, d["orig_vol"],
                    hint="звуки шнурків/розпаковки; 0 = вимк.")
        self.slider(t, 3, "Затухання в кінці, с", "fade_out", 0, 4, d["fade_out"], "{:.1f}")
        ttk.Label(t, text="Гучність автоматично вирівнюється до стандарту TikTok (−14 LUFS).",
                  style="Muted.TLabel").grid(row=4, column=0, columnspan=3, sticky="w", pady=12)

    def tab_export(self, t):
        d = engine.DEFAULT_OPTS
        self.combo(t, 0, "Кадрів за секунду", "fps", ("30", "60"), str(d["fps"]), hint="60 = плавніше, довше рендер")
        self.combo(t, 1, "Якість", "quality", engine.QUALITY, d["quality"], hint="Максимальна = найкраще, повільніше")
        self.combo(t, 2, "Кодування", "encoder", ["Авто", *engine.ENCODERS], d["encoder"],
                   hint="Авто = відеокарта, якщо є (у рази швидше)")
        ttk.Label(t, text="Формат: 1080×1920 (9:16), H.264 + AAC 192k — як рекомендує TikTok.\n"
                          "«Швидка чернетка» — 540×960 за кілька секунд, щоб перевірити монтаж.",
                  style="Muted.TLabel", justify="left").grid(row=3, column=0, columnspan=3, sticky="w", pady=12)

    # ---------- дії ----------
    def add_clips(self):
        for p in filedialog.askopenfilenames(title="Кліпи", filetypes=VIDEO):
            self.clips.insert("end", p)
        if not self.v["out"].get() and self.clips.size():
            self.v["out"].set(os.path.join(os.path.dirname(self.clips.get(0)), "tiktok_montage.mp4"))
        self.schedule_preview()

    def del_clips(self):
        for i in reversed(self.clips.curselection()):
            self.clips.delete(i)

    def move(self, d):
        sel = self.clips.curselection()
        if len(sel) != 1 or not 0 <= sel[0] + d < self.clips.size():
            return
        i, item = sel[0], self.clips.get(sel[0])
        self.clips.delete(i)
        self.clips.insert(i + d, item)
        self.clips.selection_set(i + d)

    def pick_music(self):
        p = filedialog.askopenfilename(title="Музика", filetypes=AUDIO)
        if p:
            self.v["music"].set(p)

    def pick_out(self):
        p = filedialog.asksaveasfilename(title="Зберегти як", defaultextension=".mp4", filetypes=[("MP4", "*.mp4")])
        if p:
            self.v["out"].set(p)

    def add_font(self, path=None):
        path = path or filedialog.askopenfilename(title="Шрифт", filetypes=FONTF)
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
        c = colorchooser.askcolor(self.v["accent"].get(), title="Колір акценту")[1]
        if c:
            self.v["accent"].set(c.upper())

    def on_desc(self, _):
        if self.desc.edit_modified():
            self.desc.edit_modified(False)
            self.schedule_preview()

    # ---------- збір налаштувань ----------
    def gather(self):
        g = {k: v.get() for k, v in self.v.items()}
        text = dict(hook=g["hook"], name=g["name"], handle=g["handle"], position=g["position"],
                    word_anim=g["word_anim"], lines=self.desc.get("1.0", "end").splitlines())
        style = dict(font=self.fonts.get(g["font"], engine.DEFAULT_STYLE["font"]), preset=g["preset"],
                     accent=g["accent"], size=g["size"])
        opts = {k: g[k] for k in engine.DEFAULT_OPTS if k in g}
        opts["fps"] = int(g["fps"])
        return text, style, opts

    # ---------- прев'ю ----------
    def schedule_preview(self):
        if self.pv_job:
            self.after_cancel(self.pv_job)
        self.pv_job = self.after(500, self.refresh_preview)

    def refresh_preview(self):
        self.pv_job = None
        text, style, opts = self.gather()
        sel = self.clips.curselection()
        clip = self.clips.get(sel[0] if sel else 0) if self.clips.size() else None
        png = os.path.join(tempfile.gettempdir(), "sneaker_preview.png")

        def work():
            try:
                engine.preview(png, clip, text, style, opts)
                self.after(0, lambda: self.show_preview(png))
            except Exception as e:
                msg = str(e)
                self.after(0, lambda: self.status.config(text="Прев'ю: " + msg[-200:]))
        threading.Thread(target=work, daemon=True).start()

    def show_preview(self, png):
        self.pv_img = tk.PhotoImage(file=png)
        self.pv.config(image=self.pv_img, width=self.pv_img.width(), height=self.pv_img.height())

    # ---------- рендер ----------
    def start(self, draft):
        if self.busy:
            return
        text, style, opts = self.gather()
        out = self.v["out"].get().strip()
        if draft:
            out = os.path.join(tempfile.gettempdir(), "sneaker_draft.mp4")
        elif not out:
            return messagebox.showerror("Помилка", "Обери, куди зберегти відео (вкладка «Проєкт»)")
        opts["draft"] = draft
        self.busy = True
        for b in (self.btn_go, self.btn_draft):
            b.state(["disabled"])
        args = (list(self.clips.get(0, "end")), self.v["music"].get().strip(), out, text, style, opts)
        threading.Thread(target=self.work, args=(args, draft), daemon=True).start()

    def work(self, args, draft):
        def progress(msg, frac):
            self.after(0, lambda: (self.status.config(text=msg), self.bar.config(value=frac)))
        try:
            engine.render(*args, progress=progress)
            if draft:
                self.after(0, lambda: open_file(args[2]))
            else:
                self.after(0, lambda: messagebox.showinfo("Готово", f"Відео збережено:\n{args[2]}"))
        except Exception as e:
            msg = str(e)
            self.after(0, lambda: (self.status.config(text="Помилка"), messagebox.showerror("Помилка", msg)))
        finally:
            def done():
                self.busy = False
                for b in (self.btn_go, self.btn_draft):
                    b.state(["!disabled"])
            self.after(0, done)

    # ---------- збереження налаштувань між запусками ----------
    def load(self):
        try:
            with open(SETTINGS, encoding="utf-8") as f:
                s = json.load(f)
        except (OSError, ValueError):
            return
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
        for c in s.get("clips", []):
            if os.path.exists(c):
                self.clips.insert("end", c)
        if "desc" in s:
            self.desc.delete("1.0", "end")
            self.desc.insert("1.0", s["desc"])

    def close(self):
        bundled = engine.bundled_fonts()
        s = dict(vars={k: v.get() for k, v in self.v.items()}, clips=list(self.clips.get(0, "end")),
                 desc=self.desc.get("1.0", "end-1c"),
                 custom_fonts={k: p for k, p in self.fonts.items() if k not in bundled})
        try:
            with open(SETTINGS, "w", encoding="utf-8") as f:
                json.dump(s, f, ensure_ascii=False, indent=1)
        except OSError:
            pass
        self.destroy()


if __name__ == "__main__":
    App().mainloop()
