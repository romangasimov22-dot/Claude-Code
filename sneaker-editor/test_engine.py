"""Самоперевірка двигуна на синтетичних кліпах: python test_engine.py"""
import os
import tempfile

import engine


def make(tmp):
    ff = lambda *a: engine.run(["-y", *a]).returncode == 0 or exit(f"ffmpeg failed: {a}")
    c1, c2, c3, m = (os.path.join(tmp, x) for x in ("wide.mp4", "tall.mp4", "short.mp4", "beat.wav"))
    # 2 с руху, 2.5 с застиглої картинки, ще 2 с руху
    ff("-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=30:d=2", "-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=30:d=2",
       "-filter_complex", "[0]tpad=stop_mode=clone:stop_duration=2.5[a];[a][1]concat=n=2", "-c:v", "libx264", c1)
    ff("-f", "lavfi", "-i", "mandelbrot=s=1080x1920:r=30", "-t", "3", "-c:v", "libx264", c2)
    ff("-f", "lavfi", "-i", "testsrc=s=1280x720:r=30", "-t", "0.6", "-c:v", "libx264", c3)
    # 120 BPM «бочка», перший удар на 0.23 с
    ff("-f", "lavfi", "-i", "aevalsrc='if(gte(t,0.23),sin(2*PI*60*t)*exp(-25*mod(t-0.23,0.5)),0)':s=44100:d=30", m)
    photo, logo = os.path.join(tmp, "photo.jpg"), os.path.join(tmp, "logo.png")
    ff("-f", "lavfi", "-i", "testsrc2=s=1200x900", "-frames:v", "1", photo)
    ff("-f", "lavfi", "-i", "color=c=red@0.8:s=300x120,format=rgba", "-frames:v", "1", logo)
    return [c1, c2, c3, photo, logo], m


def test():
    tmp = tempfile.mkdtemp()
    *clips, logo = make(tmp)[0]
    music = os.path.join(tmp, "beat.wav")

    iv, motion = engine.analyze(clips[0], engine.duration(clips[0]))
    assert len(iv) == 2 and iv[0][1] < 2.3 and iv[1][0] > 4.0, iv  # застиглий шматок викинуто
    src = engine.Source(clips[0])
    a, _ = src.take(1.0, best=True)
    assert not 2.0 <= a < 4.5, a                                    # застиглий шматок не обрано
    b = [src.take(0.5)[0] for _ in range(2)]
    assert len({a, *b}) == 3, (a, b)                                # шматки не повторюються

    b = engine.beats(music, 0, 20)
    period = (b[-1] - b[0]) / (len(b) - 1)
    assert abs(period - 0.5) < 0.02 and abs(b[0] - 0.23) < 0.04, (period, b[:3])

    fonts = engine.bundled_fonts()
    assert len(fonts) == 12 and "Unbounded Black" in fonts, fonts
    assert engine.ass_color("#FFD133") == "&H0033D1FF"

    text = dict(hook="Ці кросівки забирають увагу", name="Nike Air Max 90", handle="@sneaker.ua", cta="Зберігай!",
                lines=["Верх із *натуральної* шкіри", "Ціна: *4999 грн*", "{bad} \\N текст"])
    out = os.path.join(tmp, "out.mp4")
    total, n = engine.render(clips, music, out, text=text, opts=dict(target=8, encoder="CPU (x264)", transition="Мікс", logo=logo,
                                                                 outro=True, outro_len=2.0, outro_bg="#1A1A2E"))
    assert abs(total - 8) < 0.6 and n >= 6, (total, n)
    info = engine.run(["-i", out]).stderr
    assert "1080x1920" in info and "Audio: aac" in info, info
    assert abs(engine.duration(out) - total) < 0.15, engine.duration(out)
    assert os.path.getsize(os.path.join(tmp, "out_cover.jpg")) > 5000
    cap = open(os.path.join(tmp, "out_caption.txt"), encoding="utf-8").read()
    assert "#nikeairmax90" in cap and "*" not in cap and "#кросівки" in cap, cap

    # усі «нестандартні» налаштування разом: чернетка, 60 fps, без біт-синку, оригінальний звук…
    out2 = os.path.join(tmp, "out2.mp4")
    opts = dict(target=6, beat_sync=False, logo=logo, logo_pos="Зліва внизу", moments="По порядку", fit="Розмитий фон", beat_punch=0, cut_len=0.5, order="Перемішати", cut_freeze=False, speed=0.5, zoom=0,
                transition="Затемнення", look="Ч/Б", contrast=20, saturation=-10, brightness=5, sharpen=False,
                vignette=True, grain=True, progress_bar=False, music_vol=60, orig_vol=80, fade_out=0, fps=60,
                draft=True)
    style = dict(font=fonts["Pacifico"], preset="Неон", accent="#FF2D95", size=1.2)
    total2, n2 = engine.render(clips, music, out2, text={**text, "position": "Верх", "word_anim": False},
                               style=style, opts=opts)
    assert n2 == 12 and "540x960" in engine.run(["-i", out2]).stderr
    assert not os.path.exists(os.path.join(tmp, "out2_cover.jpg"))  # чернетка без обкладинки
    engine.preview(os.path.join(tmp, "pv_photo.png"), clips[3], text)
    engine.preview(os.path.join(tmp, "pv_outro.png"), clips[1], text, None, dict(logo=logo, outro=True))
    engine.preview(os.path.join(tmp, "pv_outro2.png"), None, text, None, dict(outro=True))  # кінцівка без лого
    # кінцівка без логотипа в кадрі й лого «тільки в кінці»
    engine.render(clips, music, os.path.join(tmp, "o3.mp4"), text=text,
                  opts=dict(target=5, draft=True, outro=True, logo=logo, logo_pos="Тільки в кінці"))

    for preset in engine.PRESETS:
        png = os.path.join(tmp, f"pv_{preset}.png")
        engine.preview(png, clips[0], text, dict(preset=preset, font=fonts["Unbounded Black"]),
                       dict(fit="Розмитий фон" if preset == "Неон" else "Обрізати"))
        assert os.path.getsize(png) > 10000
    import threading
    ev = threading.Event()
    ev.set()
    try:
        engine.render(clips, music, os.path.join(tmp, "c.mp4"), opts=dict(target=6, draft=True), cancel=ev)
        raise AssertionError("cancel ignored")
    except RuntimeError as e:
        assert "Скасовано" in str(e)
    print("OK", tmp, total, n)


if __name__ == "__main__":
    test()
