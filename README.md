# GitHub 片头 · GitHub Intro

一段用 Python 和 Cairo 绘制的非官方 GitHub 片头。橙色的录制灯亮起，笔记本翻开。屏幕上的 Git 分支合并成播放键，鼠标一点，GitHub 字标跟着鼓点出现。

![无声循环预览](GitHub-Preview.gif)

## 成片

两个 MP4 都是 3.4 秒、1920 × 1080、60 fps，采用 H.264 视频和 AAC 立体声。结尾保留定格，方便直接接入正片。

- [GitHub-Intro.mp4](GitHub-Intro.mp4) 的字标下方逐字出现 community。
- [GitHub-Clean.mp4](GitHub-Clean.mp4) 的结尾只显示 GitHub。

## 快速开始

在 Ubuntu 或 Debian 上可以这样安装依赖并渲染两版片头。

```sh
sudo apt install python3-venv libcairo2 ffmpeg fonts-dejavu-core fonts-liberation
git clone https://github.com/xingzihai/github.git
cd github
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 intro.py
```

输出文件默认保存在 `render/`，保留仓库根目录中的示例。再次渲染会覆盖输出目录里的同名文件。

### 使用自己的鼓点

把本地音频或短视频传给 `--sound`。脚本只使用第一条音轨，按声音起点调整开盖、分支合并、鼠标点击和字标出现的时刻。它保留原声速度，片长按最接近的 60 fps 帧数取整。

```sh
python3 intro.py --sound assets/sting.flac --output render/sync
```

短而清晰的打击乐效果最好。自动检测可能把人声、杂音或回声当成鼓点。需要精确控制时，可以在 `intro.py` 中调整默认音轨的 `CUES`，随后省略 `--sound` 重新渲染。

## 重新渲染

播放成片无需安装依赖。修改动画时需要 Python 3.9 或更高版本、Cairo 和带 libx264 编码器的 FFmpeg。REC 使用 DejaVu Sans 粗体，community 使用 Liberation Sans 常规体，GitHub 的六个字母由脚本直接绘制。

只渲染纯字标版并输出 4K 时运行以下命令。

```sh
python3 intro.py --version clean --height 2160 --output render
```

- `--version` 可选 `community`、`clean` 或 `both`，默认输出两版。
- `--height` 可选 720、1080 或 2160，画面比例固定为 16∶9。
- `--samples 1` 适合快速预览。默认每帧采样 5 次，给快速移动的边缘加上轻微运动模糊。
- 修改 `intro.py` 中的 `ORANGE` 可以换主色。`CUES` 的每一对数字分别表示音轨时间和动画时间，单位都是秒。
- 配套音轨 `assets/sting.flac` 由 Sound 生成，使用键盘敲击和原创鼓点。剪辑时调整了增益和尾部淡出。

## 相关项目

可以参考 [PornhubIntro](https://github.com/BinTianqi/PornhubIntro) 的浏览器动画生成器和 [Plogo](https://github.com/HypoX64/Plogo) 的 After Effects 模板。本工程独立绘制，运行时无需下载这两个项目。

## 许可

本项目采用 [MIT 许可证](LICENSE)。GitHub 名称及相关商标归各自权利人所有。本项目与 GitHub 官方无关。
