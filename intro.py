"""Render the GitHub bumper using Cairo and FFmpeg. Coordinates are in 1080p pixels."""
from __future__ import annotations

import argparse
import math
import subprocess
import sys
from array import array
from pathlib import Path
from contextlib import contextmanager

import cairocffi as cairo

BLACK = (0, 0, 0)
WHITE = (1, 1, 1)
ORANGE = (1, .6, 0)
TAU = 2 * math.pi
ROOT = Path(__file__).resolve().parent


def ramp(t, a, b):
    return min(1., max(0., (t - a) / (b - a)))


def smooth(x):
    return x*x*(3 - 2*x)


def ease(x):
    return 1-(1-x)**3


def pop(x, k=1.35):
    return 1 + (x - 1)**2 * ((k + 1)*(x - 1) + k)


def tween(a, b, p):
    return a*(1-p) + b*p


@contextmanager
def place(ctx, x=0., y=0., sx=1., sy=None, rot=0.):
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.scale(max(.0001, sx), max(.0001, sy if sy is not None else sx))
    try:
        yield
    finally:
        ctx.restore()


def paint(ctx, color, alpha=1):
    ctx.set_source_rgba(*color, alpha)
    ctx.fill()


def rect(ctx, x, y, w, h, r=0):
    if not r:
        ctx.rectangle(x, y, w, h)
        return
    r = min(r, w/2, h/2)
    ctx.new_sub_path()
    for i, (px, py) in enumerate(((x+w-r, y+r), (x+w-r, y+h-r), (x+r, y+h-r), (x+r, y+r))):
        ctx.arc(px, py, r, (i-1)*TAU/4, i*TAU/4)
    ctx.close_path()


def dot(ctx, x, y, r, color=ORANGE):
    ctx.new_sub_path()
    ctx.arc(x, y, r, 0, TAU)
    paint(ctx, color)


def polygon(ctx, pts):
    ctx.move_to(*pts[0])
    for pt in pts[1:]:
        ctx.line_to(*pt)
    ctx.close_path()


def type_path(ctx, txt, size, weight=cairo.FONT_WEIGHT_BOLD, font="Liberation Sans"):
    ctx.select_font_face(font, cairo.FONT_SLANT_NORMAL, weight)
    ctx.set_font_size(size)
    left, top, width, height = ctx.text_extents(txt)[:4]
    ctx.move_to(-left-width/2, -top-height/2)
    ctx.text_path(txt)


# Each glyph has its own outline so its pivot and travel can be controlled separately.
def git_g(c):
    c.move_to(153, 49)
    c.line_to(117, 55)
    c.curve_to(111, 36, 98, 28, 80, 28)
    c.curve_to(52, 28, 37, 48, 37, 80)
    c.curve_to(37, 114, 52, 133, 81, 133)
    c.curve_to(97, 133, 112, 128, 121, 120)
    c.line_to(121, 99)
    c.line_to(81, 99)
    c.line_to(81, 71)
    c.line_to(155, 71)
    c.line_to(155, 136)
    c.curve_to(138, 153, 109, 163, 80, 163)
    c.curve_to(29, 163, 0, 132, 0, 81)
    c.curve_to(0, 28, 31, -3, 81, -3)
    c.curve_to(120, -3, 145, 15, 153, 49)
    c.close_path()


def git_i(c):
    rect(c, 0, -2, 34, 29)
    rect(c, 0, 43, 34, 117)


def git_t(c):
    c.move_to(17, 16)
    c.line_to(50, 6)
    c.line_to(50, 43)
    c.line_to(75, 43)
    c.line_to(75, 68)
    c.line_to(50, 68)
    c.line_to(50, 119)
    c.curve_to(50, 136, 57, 138, 75, 133)
    c.line_to(78, 159)
    c.curve_to(71, 161, 62, 163, 52, 163)
    c.curve_to(26, 163, 17, 152, 17, 127)
    c.line_to(17, 68)
    c.line_to(0, 68)
    c.line_to(0, 43)
    c.line_to(17, 43)
    c.close_path()


def hub(c):
    rect(c, 0, 0, 36, 160)
    rect(c, 101, 0, 36, 160)
    rect(c, 34, 62, 69, 30)
    c.move_to(159, 43)
    c.line_to(193, 43)
    c.line_to(193, 111)
    c.curve_to(193, 128, 199, 136, 213, 136)
    c.curve_to(229, 136, 236, 124, 236, 105)
    c.line_to(236, 43)
    c.line_to(270, 43)
    c.line_to(270, 160)
    c.line_to(238, 160)
    c.line_to(238, 144)
    c.curve_to(229, 157, 216, 163, 199, 163)
    c.curve_to(173, 163, 159, 147, 159, 119)
    c.close_path()
    c.move_to(293, 160)
    c.line_to(293, -2)
    c.line_to(327, -2)
    c.line_to(327, 57)
    c.curve_to(335, 46, 347, 40, 362, 40)
    c.curve_to(393, 40, 411, 64, 411, 101)
    c.curve_to(411, 139, 392, 163, 362, 163)
    c.curve_to(347, 163, 334, 157, 325, 145)
    c.line_to(325, 160)
    c.close_path()
    c.move_to(326, 101)
    c.curve_to(326, 123, 335, 137, 352, 137)
    c.curve_to(368, 137, 377, 124, 377, 101)
    c.curve_to(377, 79, 368, 67, 352, 67)
    c.curve_to(336, 67, 326, 79, 326, 101)
    c.close_path()


def badge(ctx):
    rect(ctx, -230, -109, 460, 218, 22)
    paint(ctx, ORANGE)
    with place(ctx, -206, -80):
        hub(ctx)
        paint(ctx, BLACK)


def recording(c, t):
    # Snap the recording light on, then drop the whole lockup into the hinge.
    appear = pop(ramp(t, 0, .20), 1.45)
    drop = ramp(t, .47, .718)
    with place(c, y=182*drop**2):
        c.rectangle(-460, -350, 920, 552-182*drop**2)
        c.clip()
        with place(c, sx=1-.42*drop**3, sy=1-.96*drop**3):
            dot(c, -186, 0, 57*appear*(1-.18*math.sin(math.pi*ramp(t, .27, .41))))
            with place(c, x=79, sx=pop(ramp(t, .04, .26), 1.0)):
                type_path(c, 'REC', 159, font='DejaVu Sans')
                paint(c, ORANGE)


def lid(c, y, open_angle):
    # Perspective projection of the top edge as it swings back from the viewer.
    angle = math.radians(96 * open_angle)
    ratio = 1 / (1 - .19 * math.cos(angle))
    top_y = y - 341 * math.sin(angle) * ratio
    top_w = 270 * ratio
    if y-top_y < 2:
        return
    with place(c):
        c.set_line_join(cairo.LINE_JOIN_ROUND)
        c.set_line_width(28)
        c.set_source_rgb(*ORANGE)
        polygon(c, [(-270, y), (-top_w, top_y), (top_w, top_y), (270, y)])
        c.stroke()
        if open_angle > .62:
            dot(c, 0, top_y, 4.2*smooth(ramp(open_angle, .62, .84)), BLACK)


def laptop(c, t):
    arrive = pop(ramp(t, .57, .92), 1.35)
    opening = pop(ramp(t, .723, 1.26), 1.13)
    exit_p = ramp(t, 1.78, 2.10)
    y = 192 + 28*(1-arrive)
    if exit_p < 1 and arrive > 0:
        with place(c, y=35*exit_p, sx=1 + .48*exit_p**2):
            c.push_group()
            lid(c, y-26, opening)
            with place(c, y=y, sx=arrive, sy=min(1, arrive*1.6)):
                c.move_to(-349, -3)
                c.line_to(-61, -3)
                c.curve_to(-59, 7, -51, 10, -42, 10)
                c.line_to(42, 10)
                c.curve_to(51, 10, 59, 7, 61, -3)
                c.line_to(349, -3)
                c.curve_to(349, 20, 332, 34, 300, 34)
                c.line_to(-300, 34)
                c.curve_to(-332, 34, -349, 20, -349, -3)
                paint(c, ORANGE)
            c.pop_group_to_source()
            c.paint_with_alpha(1-smooth(exit_p))


def commit(c, x, y, amount, color):
    if amount > 0:
        dot(c, x, y, 26*amount, color)
        dot(c, x, y, 11.5*amount, BLACK)


def branch(c, t):
    # The side branch peels away from the lower commit and rejoins at the top.
    join = smooth(ramp(t, 1.67, 1.94))
    with place(c, y=tween(1, 0, join), sx=1-.36*join):
        c.set_line_cap(cairo.LINE_CAP_ROUND)
        x, r = tween(-53, 0, join), tween(57, 0, join)
        travel = ease(ramp(t, 1.10, 1.55))
        if travel > 0:
            c.set_line_width(14)
            c.set_source_rgb(*ORANGE)
            c.move_to(x, 82)
            c.line_to(x, 82-164*travel)
            c.stroke()
        # Trim the Bezier path by length to get a constant-speed stroke.
        start = ramp(t, 1.17, 1.62)
        if start > 0:
            c.move_to(x, 82)
            c.curve_to(x, 28, r, 66, r, 0)
            c.curve_to(r, -66, x, -28, x, -82)
            path = c.copy_path_flat()
            c.new_path()
            pts = [pt for code, pt in path if code in (cairo.PATH_MOVE_TO, cairo.PATH_LINE_TO)]
            lengths = [math.dist(a, b) for a, b in zip(pts, pts[1:])]
            remain = sum(lengths)*smooth(start)
            c.move_to(*pts[0])
            for a, b, length in zip(pts, pts[1:], lengths):
                if remain < length:
                    c.line_to(*[tween(u, v, remain/length) for u, v in zip(a, b)])
                    break
                c.line_to(*b)
                remain -= length
            c.set_line_width(14)
            c.set_source_rgb(*ORANGE)
            c.stroke()
        commit(c, x, 82, pop(ramp(t, 1.0, 1.22)), ORANGE)
        commit(c, r, 0, pop(ramp(t, 1.295, 1.475))*(1-join), ORANGE)
        commit(c, x, -82, pop(ramp(t, 1.495, 1.675)), ORANGE)
        if join:
            dot(c, x, -82, join * 12)


def pointer(c, t):
    flight = ease(ramp(t, 1.95, 2.36))
    leave = ramp(t, 2.46, 2.65)
    if flight <= 0 or leave >= 1:
        return
    press = math.sin(math.pi*ramp(t, 2.30, 2.49))
    with place(c, x=61 + 435*(1-flight) + 44*leave,
               y=51 + 292*(1-flight)**1.4 + 82*leave,
               sx=(1-.19*press)*(1-leave**2)*pop(ramp(t, 1.95, 2.12)), rot=-.24):
        c.set_line_join(cairo.LINE_JOIN_ROUND)
        polygon(c, [(0, 0), (3, 128), (34, 99), (54, 153), (80, 143), (59, 90), (101, 88)])
        c.set_line_width(13)
        c.set_source_rgb(*BLACK)
        c.stroke_preserve()
        paint(c, WHITE)


def play(c, t):
    ring = pop(ramp(t, 1.735, 2.03), .86)
    press = math.sin(math.pi*ramp(t, 2.30, 2.49))
    finish = ramp(t, 2.43, 2.72)
    radius = 110 + 54*smooth(ramp(t, 1.80, 2.14))
    with place(c, sx=(1-.14*press)*(1-finish**2)):
        c.set_line_cap(cairo.LINE_CAP_ROUND)
        if ring > 0:
            c.set_source_rgb(*ORANGE)
            c.set_line_width(20+6*smooth(ramp(t, 1.84, 2.09)))
            c.arc(0, 0, radius, -TAU/4, -TAU/4 + TAU*ring)
            c.stroke()
        if t>1.81:
            with place(c, sx=pop(ramp(t, 1.81, 2.12), 1.8), rot=-.30*(1-smooth(ramp(t, 1.81, 2.1)))):
                polygon(c, [(-44, -82), (91, 0), (-44, 82)])
                c.set_line_join(cairo.LINE_JOIN_ROUND)
                c.set_line_width(9)
                c.set_source_rgb(*ORANGE)
                c.stroke_preserve()
                paint(c, ORANGE)
    if 2.39 < t < 2.72:
        ripple = ease(ramp(t, 2.39, 2.72))
        c.set_line_width(2+11*(1-ripple))
        c.arc(0, 0, 143+142*ripple, 0, TAU)
        c.set_source_rgba(*ORANGE, 1-ripple)
        c.stroke()
    pointer(c, t)


def community(c, t):
    text = 'community'
    c.select_font_face("Liberation Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    c.set_font_size(77)
    advances = [c.text_extents(letter)[4] for letter in text]
    track = (746-sum(advances))/(len(text)-1)
    x = -373
    for i, (letter, width) in enumerate(zip(text, advances)):
        start = 3.04 + i*.037
        p = ramp(t, start, start+.272)
        if p > 0:
            s = pop(p, 1.25)
            with place(c, x + width/2, 165 + 58*(1-s), sx=s, sy=s, rot=-.23*(1-s)):
                c.move_to(-width/2, 20)
                c.text_path(letter)
                paint(c, WHITE, ease(p))
        x += width + track


def wordmark(c, t, subtitle):
    lift = smooth(ramp(t, 2.84, 3.32)) if subtitle else 0
    with place(c, y=-47*lift, sx=1.09):
        for x, width, outline, delay in [(-391, 155, git_g, 0), (-214, 34, git_i, .058), (-167, 78, git_t, .109)]:
            start = 2.53+delay
            # An amber silhouette leads each white glyph through the same matte.
            for lag, color in [(0, ORANGE), (.045, WHITE)]:
                u = ramp(t, start+lag, start+lag+.315)
                if u <= 0 or (color==ORANGE and t>start+.38):
                    continue
                with place(c):
                    c.rectangle(x-8, -134, width+16, 242)
                    c.clip()
                    c.translate(x, -80+202*(1-pop(u, 1.22)))
                    outline(c)
                    paint(c, color)
        p = ramp(t, 2.685, 3.135)
        if p > 0:
            # Quarter turn around the right-hand badge's vertical centre line.
            flip = pop(p, 1.28)
            with place(c, 161+115*(1-flip), -58*(1-flip), sx=math.sin(flip*TAU/4)*(1+.017*math.sin(p*math.pi)), sy=.72+.28*flip, rot=.32*(1-flip)):
                badge(c)
        if subtitle and t>=3.04:
            community(c, t)


def scene(c, t, subtitle=True):
    c.set_source_rgb(*BLACK)
    c.paint()
    if 0 < t < .718:
        recording(c, t)
    if .57 < t < 2.10:
        laptop(c, t)
    if 1.0 < t < 1.94:
        with place(c):
            if t>1.73:
                c.push_group()
            branch(c, t)
            if t>1.73:
                c.pop_group_to_source()
                c.paint_with_alpha(1-smooth(ramp(t, 1.73, 1.94)))
    if 1.735 < t < 2.72:
        with place(c):
            play(c, t)
    if t>=2.53:
        wordmark(c, t, subtitle)


# Map seconds in the soundtrack to animation cues. The last accent is at 1.98 s.
CUES = ((0., 0.), (.22, .32), (.39, .59), (.49, .76), (.62, 1.01),
        (.75, 1.20), (.89, 1.41), (1., 1.59), (1.14, 1.76),
        (1.29, 2.02), (1.5, 2.395), (1.68, 2.59), (1.98, 2.94),
        (2.45, 3.62), (3.4, 4.9))
FPS = 60


def detect_hits(path):
    """Measure rapid rises in energy in 5 ms windows of a local audio track."""
    # AAC packets can include padding after the declared end of the clip.
    duration = subprocess.check_output([
        'ffprobe', '-v', 'error', '-protocol_whitelist', 'file,pipe',
        '-select_streams', 'a:0', '-show_entries', 'stream=duration',
        '-of', 'default=nw=1:nk=1', str(path),
    ], text=True).strip()
    trim = ['-t', duration] if duration not in ('', 'N/A') else []
    raw = subprocess.check_output([
        'ffmpeg', '-nostdin', '-v', 'error', '-protocol_whitelist', 'file,pipe',
        '-i', str(path), '-map', '0:a:0', *trim, '-ac', '1', '-ar', '24000',
        '-f', 's16le', 'pipe:1',
    ])
    samples = array('h', raw)
    if sys.byteorder == 'big':
        samples.byteswap()
    length = len(samples) / 24000
    energy = [0.] * 5
    peaks = []
    for i in range(0, len(samples), 120):
        chunk = samples[i:i+120]
        rms = math.sqrt(sum(x*x for x in chunk) / len(chunk))
        rise = rms - sum(energy[-5:])/5
        energy.append(rms)
        if rise > 0:
            peaks.append((rise, i / 24000))
    hits = []
    for strength, t in sorted(peaks, reverse=True):
        if hits and strength < .09 * hits[0][1]:
            break
        if all(abs(t - prev) > .075 for prev, _ in hits):
            hits.append((t, strength))
    if len(hits) < 2:
        raise ValueError("No clear sequence of hits in this track.")
    return length, hits


def sync_cues(length, hits):
    """Move key poses to nearby attacks while keeping all transitions ordered."""
    frames = round(length * FPS)
    if frames < len(CUES):
        raise ValueError("The audio is too short to show every transition.")
    level = max(strength for _, strength in hits)
    # Reserve space for the subtitle and lock the badge to a late strong attack.
    accents = [t for t, strength in hits
               if .42*length <= t <= .85*length and strength >= .40*level]
    landing = round(max(accents, default=.66*length) * FPS)
    base = [time / CUES[-3][0] * landing for time, _ in CUES[:-2]]
    cues = [CUES[0]]
    for i in range(1, len(base)-1):
        target = base[i]
        radius = .46 * min(target - base[i-1], base[i+1] - target)
        options = [(strength / level - .35 * abs(t*FPS-target)/radius, round(t*FPS))
                   for t, strength in hits if abs(t*FPS-target) <= radius]
        frame = max(options, default=(0, round(target)))[1]
        cues.append((frame/FPS, CUES[i][1]))
    cues.extend([(landing/FPS, CUES[-3][1]),
                 (min(landing/FPS + .47, (landing+frames)/(2*FPS)), CUES[-2][1]),
                 (frames/FPS, CUES[-1][1])])
    if any(a[0] >= b[0] for a, b in zip(cues, cues[1:])):
        raise ValueError("The hits are too close for this animation.")
    return cues


def animation_time(seconds, cues=CUES):
    for (start, a), (end, b) in zip(cues, cues[1:]):
        if seconds <= end:
            return tween(a, b, ramp(seconds, start, end))
    return cues[-1][1]


def render_file(dest, subtitle, height, samples, sound, cues):
    width = height*16//9
    length = cues[-1][0]
    buffer = cairo.ImageSurface(cairo.FORMAT_RGB24, width, height)
    accum = cairo.ImageSurface(cairo.FORMAT_RGB24, width, height)
    out = cairo.Context(accum)
    brush = cairo.Context(buffer)
    options = cairo.FontOptions()
    options.set_hint_metrics(cairo.HINT_METRICS_OFF)
    options.set_hint_style(cairo.HINT_STYLE_NONE)
    brush.set_font_options(options)
    brush.set_antialias(cairo.ANTIALIAS_BEST)
    brush.translate(width/2, height/2)
    brush.scale(height/1080, height/1080)

    cmd = ['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr0',
           '-s', f'{width}x{height}', '-framerate', str(FPS), '-i', 'pipe:0', '-i', str(sound),
           '-map', '0:v:0', '-map', '1:a:0', '-af', 'apad', '-t', str(length),
           '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
           '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
           '-c:v', 'libx264', '-preset', 'medium', '-crf', '13', '-threads', '6',
           '-c:a', 'aac', '-b:a', '224k', '-ar', '48000', '-movflags', '+faststart',
           '-metadata', 'title=GitHub' + (' community' if subtitle else ''), str(dest)]
    print(f'Rendering {dest} ({width}x{height}, {FPS} fps)', flush=True)
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as ff:
        last_still = None
        for frame in range(round(length*FPS)):
            seconds = frame/FPS
            if last_still is not None:
                ff.stdin.write(last_still)
                continue
            count = samples if frame else 1
            # Integrate a short shutter for moving edges. The resting logo stays crisp.
            for i in range(count):
                dt = ((i+.5)/count-.5)*.48/FPS
                with place(brush):
                    scene(brush, animation_time(seconds+dt, cues), subtitle)
                out.set_source_surface(buffer, 0, 0)
                out.paint_with_alpha(1/(i+1))
            accum.flush()
            pixels = accum.get_data()
            if animation_time(seconds-.5/FPS, cues) >= (3.62 if subtitle else 3.14):
                last_still = bytes(pixels)
            ff.stdin.write(pixels)
        ff.stdin.close()
        if ff.wait():
            raise RuntimeError(f'Encoding failed: {dest}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--height', type=int, choices=(720, 1080, 2160), default=1080)
    parser.add_argument('--version', choices=('community', 'clean', 'both'), default='both')
    parser.add_argument('--output', type=Path, default=ROOT / 'render')
    parser.add_argument('--sound', type=Path, help='Sync to a local audio or short video file')
    parser.add_argument('--samples', type=int, choices=range(1, 10), default=5)
    args = parser.parse_args()
    sound, cues = ROOT / 'assets' / 'sting.flac', CUES
    if args.sound is not None:
        sound = args.sound.resolve()
        if not sound.is_file():
            parser.error('--sound requires an existing local file')
        try:
            cues = sync_cues(*detect_hits(sound))
        except (ValueError, subprocess.CalledProcessError) as exc:
            parser.error(str(exc))
        print('Animation cues (s):', ' '.join(f'{s:.3f}' for s, _ in cues))
    args.output.mkdir(parents=True, exist_ok=True)
    targets = [('community', 'GitHub-Intro.mp4'), ('clean', 'GitHub-Clean.mp4')]
    jobs = [(v, args.output/name) for v, name in targets if args.version in (v, 'both')]
    if any(dest.resolve() == sound.resolve() for _, dest in jobs):
        parser.error('Choose an output folder different from the input file location.')
    for version, dest in jobs:
        render_file(dest, version == 'community', args.height, args.samples, sound, cues)


if __name__ == '__main__':
    main()
