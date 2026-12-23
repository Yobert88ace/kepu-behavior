# 行为科普动画工作流

这是 `$kepu-behavior` 的可移植副本，用蓝色教学人偶和离线 Three.js 项目制作行为动作科普动画。模板包含 Blender 源模型、同源 GLB、扶杆示例、咳嗽案例、离线页面、预编译 bundle、分轨音频和 Three.js 许可文件。

## 安装与依赖

把整个目录复制到 Codex 技能目录。默认路径是 `$HOME\.codex\skills\kepu-behavior`。设置了 `CODEX_HOME` 时，路径是 `$env:CODEX_HOME\skills\kepu-behavior`。复制完成后，模板仍保留在 `assets\template`，初始化脚本在 `scripts\init_project.py`。

重建或渲染需要 Python 3、Node.js、npm、Chrome 和 ffmpeg。Three.js、esbuild、Playwright Core 的版本见 `assets\template\common\package.json`。ffprobe 是质检脚本的必需项。只有重新生成咳嗽音频时才需要 numpy 和 scipy，直接使用随模板提供的音频时不需要它们。

## 扶杆示例

下面的 PowerShell 命令会在当前目录创建独立项目。默认配置时长是 4.2 秒，预览页面是项目内的 `workflow\example.html`。

```powershell
$skillRoot = if ($env:CODEX_HOME) { Join-Path $env:CODEX_HOME 'skills\kepu-behavior' } else { Join-Path $HOME '.codex\skills\kepu-behavior' }
$projectRoot = Join-Path (Get-Location) 'behavior-example'
New-Item -ItemType Directory -Force $projectRoot | Out-Null
python -X utf8 (Join-Path $skillRoot 'scripts\init_project.py') example $projectRoot
Set-Location $projectRoot
npm install
node workflow\example_render.cjs preview 2.2
node workflow\example_render.cjs render
python workflow\scripts\check_export.py '.\workflow\上车先握稳扶杆_示例.mp4' --duration 4.2 --fps 60 --size 1920x1080 --audio absent --json '.\qa\example-report.json'
```

预览图写入 `workflow\example_preview.jpg`，视频写入 `workflow\上车先握稳扶杆_示例.mp4`。示例没有音轨，所以质检使用 `--audio absent`。

## 咳嗽案例

下面的命令会创建另一个独立项目。播放器页面是项目根目录的 `index.html`，预览帧写入 `qa\preview`。渲染器先输出无声画面 `silent.mp4`，再用随模板提供的混音文件生成带声音的成片。

```powershell
$skillRoot = if ($env:CODEX_HOME) { Join-Path $env:CODEX_HOME 'skills\kepu-behavior' } else { Join-Path $HOME '.codex\skills\kepu-behavior' }
$projectRoot = Join-Path (Get-Location) 'behavior-cough'
New-Item -ItemType Directory -Force $projectRoot | Out-Null
python -X utf8 (Join-Path $skillRoot 'scripts\init_project.py') cough $projectRoot
Set-Location $projectRoot
npm install
node render.cjs preview 0 3.2 9.7 11.4 18.3 26.8 33.4
node render.cjs render
ffmpeg -nostdin -n -i '.\silent.mp4' -i '.\audio\mix.wav' -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart '.\咳嗽模拟实验室_成片.mp4'
python workflow\scripts\check_export.py '.\咳嗽模拟实验室_成片.mp4' --duration 33.6 --fps 60 --size 1920x1080 --audio required --json '.\qa\cough-report.json' --cuts 4.1,8.4,12.1,25,29.2 --qa-dir '.\qa\cuts'
```

如果重新生成音频，先运行 `python audio\make_audio.py`。完成后可用 `node storyboard.cjs '.\咳嗽模拟实验室_成片.mp4' '.\六段分镜.png'` 从实际成片抽帧。技术质检仍需人工回看手部与道具接触、遮挡、动作切点和完整播放。橙色粒子只是原理示意，不能当作病原体数量或传播概率。

制作时请记录参考片和素材来源、许可及核验日期。医疗或安全建议须使用当前可靠资料复核。`assets\template` 是工作流母版，生成项目中的成片、缓存和质检输出不应回写母版。
