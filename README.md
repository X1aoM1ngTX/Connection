# Connection · 程序员摸鱼刷卡记词

面向程序员的轻量 Android 单词卡片 App（**Vue 3 + Capacitor**），主打：
- **戴耳机摸鱼即刷**：点击单词或切卡自动听读发音，不检测跟读、零心理负担
- **按计算机知识树由浅入深**：`L1 C 语言关键字` → `L2 Java 核心词` → `L3 数据结构与算法` → `L4 计算机网络` → `L5 计算机组成与系统` → `L6 AI 深度学习与行业黑话`
- **程序员专属记忆点**：词源本意 → 技术引申义、高频发音避坑、一行代码上下文、可点击听读的工程例句
- **100% 离线零订阅**：本地 JSON 词包 + 预生成 MP3 发音（缺失时自动回退系统 TTS）+ `localStorage` 进度持久化

---

## 一、电脑端快速启动与预览

```bash
npm install
npm run dev
```

启动后：
- 电脑浏览器打开终端显示的地址（建议按 `F12` 切换到手机视图体验）。
- 手机连同一 Wi-Fi，直接打开终端显示的 `Network` 地址（如 `http://192.168.x.x:5173`）就能先在安卓手机上摸鱼试用！

---

## 二、批量生成离线 MP3 发音（推荐）

内置了 Python 脚本，使用免费的 `edge-tts` 给所有词包生成清晰自然的离线英文发音：

```bash
pip install edge-tts
python scripts/generate_audio.py --examples
```

音频会输出到 `public/audio/<packId>/`，打包时自动随 APK 一起内置，地铁断网也能秒播。

---

## 三、打包成安卓 APK

### 方式 A：本地 Android Studio 打包
1. 安装 [Android Studio](https://developer.android.com/studio)（含 Android SDK）。
2. 执行：
   ```bash
   npm run cap:sync
   npm run cap:open
   ```
3. 在 Android Studio 中连接手机点 Run，或点击 `Build → Build Bundle(s) / APK(s) → Build APK(s)` 导出安装包。

### 方式 B：免装环境，用 GitHub Actions 云端打包
仓库已内置 `.github/workflows/android-apk.yml`，推送到 GitHub 后在 **Actions** 页面即可自动编译并下载 `connection-debug-apk`。

---

## 四、添加或修改词库

直接编辑 `src/data/packs/` 下的 JSON 文件即可，新增词包后在 `src/data/packs.js` 里导入并加入 `PACKS` 数组。字段说明：

```json
{
  "id": "volatile",
  "word": "volatile",
  "phonetic": "/ˈvɒlətaɪl/",
  "pos": "adj. / keyword",
  "meaning": "易变的、易挥发的（禁止编译器缓存优化）",
  "etymology": "词源本意与技术引申义",
  "pitfall": "容易读错的重音或音标提示（可选）",
  "code": "volatile uint32_t *reg;",
  "example": "Always declare hardware status flags as volatile.",
  "exampleZh": "硬件状态标志位务必声明为 volatile。"
}
```
