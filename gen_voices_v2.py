"""
《麻將胡了 2》實機還原版・男女雙聲線語音批次生成腳本 (gen_voices_v2.py)
--------------------------------------------------------------------
依據實機影片聲線分工配置：
  - 渾厚霸氣男聲 (zh-CN-YunjianNeural)：負責所有連消倍數（兩倍/三倍/四倍/五倍/六倍/十倍）、
    紅中、白板、八萬、二筒（與選用事件語音）。
  - 粵語雀局男聲 (zh-HK-WanLungNeural)：預設負責「發財！」（最接近實機港式雀局感，
    可加 --mandarin-only 改為國語男聲）。
  - 清脆活潑女聲 (zh-CN-XiaoyiNeural)：負責五筒（「中間一點紅！」）、五條、二條、一筒。

安裝需求：
    pip install edge-tts

執行方式：
    python gen_voices_v2.py

常用選用參數：
    python gen_voices_v2.py --plain-names    # 五筒改唸標準「五筒！」而非實機口語「中間一點紅！」
    python gen_voices_v2.py --mandarin-only  # 「發財！」改用國語男聲（不用粵語男聲）
    python gen_voices_v2.py --tw-accent      # 全改用台灣國語男女雙聲線
    python gen_voices_v2.py --no-trim        # 跳過 ffmpeg 自動裁切靜音
"""

import argparse
import asyncio
import os
import shutil
import subprocess
import edge_tts

OUT_DIR = "voice"


def build_clips(plain_names: bool, mandarin_only: bool, tw_accent: bool):
    if tw_accent:
        male_voice = "zh-TW-YunJheNeural"
        female_voice = "zh-TW-HsiaoChenNeural"
        fa_voice = male_voice
    else:
        male_voice = "zh-CN-YunjianNeural"     # 渾厚有氣勢的男聲（倍數＋大字牌／萬子）
        female_voice = "zh-CN-XiaoyiNeural"    # 清脆活潑女聲（條子／筒子）
        fa_voice = male_voice 

    wutong_text = "五筒！" if plain_names else "中間一點紅！"

    # 格式：檔名: (聲線, 朗讀文字, 語速, 音高)
    return {
        # 1) s1 ~ s9 麻將牌面語音（男女雙聲線分工，已對齊 s1.png ~ s9.png）
        "v_sym_1.mp3": (fa_voice,     "發財！",   "+8%",  "-2Hz"),  # s1 發財（粵語/渾厚男聲）
        "v_sym_2.mp3": (male_voice,   "紅中！",   "+10%", "-4Hz"),  # s2 紅中（沉穩男聲）
        "v_sym_3.mp3": (male_voice,   "白板！",   "+10%", "-4Hz"),  # s3 白板（沉穩男聲）
        "v_sym_4.mp3": (male_voice,   "八萬！",   "+12%", "-4Hz"),  # s4 八萬（沉穩男聲）
        "v_sym_5.mp3": (female_voice, wutong_text, "+16%", "+6Hz"), # s5 五筒（清脆女聲）
        "v_sym_6.mp3": (female_voice, "五條！",   "+16%", "+6Hz"),  # s6 五條（清脆女聲）
        "v_sym_7.mp3": (male_voice,   "二筒！",   "+14%", "-3Hz"),  # s7 二筒（俐落男聲）
        "v_sym_8.mp3": (female_voice, "二條！",   "+16%", "+6Hz"),  # s8 二條（清脆女聲）
        "v_sym_9.mp3": (female_voice, "一筒！",   "+16%", "+6Hz"),  # s9 一筒（清脆女聲）

        # 2) 連消倍數語音（全由低沉宏亮的霸氣男聲播報，倍數越高氣勢越強）
        "v_mul_2.mp3":  (male_voice, "兩倍！", "+10%", "-5Hz"),
        "v_mul_3.mp3":  (male_voice, "三倍！", "+10%", "-4Hz"),
        "v_mul_4.mp3":  (male_voice, "四倍！", "+10%", "-4Hz"),
        "v_mul_5.mp3":  (male_voice, "五倍！", "+8%",  "-3Hz"),
        "v_mul_6.mp3":  (male_voice, "六倍！", "+8%",  "-3Hz"),
        "v_mul_10.mp3": (male_voice, "十倍！", "+6%",  "-2Hz"),

        # 3) 選用事件語音（index_24.html 預設關閉，開啟 announceSpecialEvents: true 時啟用）
        "v_hu.mp3":           (male_voice,   "胡！",           "+4%",  "-2Hz"),
        "v_tingpai.mp3":      (female_voice, "聽牌！",         "+12%", "+6Hz"),
        "v_fg_trigger.mp3":   (male_voice,   "免費旋轉！",     "+6%",  "-2Hz"),
        "v_fg_retrigger.mp3": (male_voice,   "再加免費旋轉！", "+8%",  "-2Hz"),
        "v_bigwin.mp3":       (male_voice,   "大獎！",         "+4%",  "-3Hz"),
        "v_megawin.mp3":      (male_voice,   "巨獎！",         "+4%",  "-2Hz"),
        "v_superwin.mp3":     (male_voice,   "超級巨獎！",     "+4%",  "-2Hz"),
        "v_maxwin.mp3":       (male_voice,   "最高大獎！",     "+4%",  "-2Hz"),
        "v_totalwin.mp3":     (male_voice,   "共贏得！",       "+6%",  "-3Hz"),
    }


def trim_and_normalize_with_ffmpeg(path: str, ffmpeg_bin: str) -> None:
    """若系統有安裝 ffmpeg，自動裁切開頭/結尾多餘靜音並標準化音量，讓機台出聲零延遲。"""
    tmp_path = path + ".tmp.mp3"
    af = (
        "silenceremove=start_periods=1:start_duration=0.01:start_threshold=-45dB,"
        "areverse,"
        "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,"
        "areverse,"
        "dynaudnorm=f=150:g=15:p=0.92"
    )
    cmd = [
        ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error",
        "-i", path, "-af", af, "-b:a", "128k", tmp_path
    ]
    res = subprocess.run(cmd)
    if res.returncode == 0 and os.path.exists(tmp_path) and os.path.getsize(tmp_path) > 512:
        os.replace(tmp_path, path)
    elif os.path.exists(tmp_path):
        os.remove(tmp_path)


async def generate_all(clips: dict, trim: bool) -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    ffmpeg_bin = shutil.which("ffmpeg") if trim else None

    if ffmpeg_bin:
        print("偵測到 ffmpeg：生成後將自動裁切頭尾靜音並標準化音量。")
    else:
        print("提示：未偵測到 ffmpeg，將直接輸出原始 mp3（建議用 Audacity 修掉開頭空白）。")

    for filename, (voice_name, text, rate, pitch) in clips.items():
        path = os.path.join(OUT_DIR, filename)
        comm = edge_tts.Communicate(text=text, voice=voice_name, rate=rate, pitch=pitch)
        await comm.save(path)
        if ffmpeg_bin:
            trim_and_normalize_with_ffmpeg(path, ffmpeg_bin)
        print(f"  [OK] {path:<28s} <- [{voice_name}] {text}")

    print(f"\n完成！共生成 {len(clips)} 個男女雙聲線語音檔於 ./{OUT_DIR}/ 資料夾。")


def main() -> None:
    parser = argparse.ArgumentParser(description="批次生成《麻將胡了2》實機男女雙聲線語音檔")
    parser.add_argument("--plain-names", action="store_true", help="五筒改唸「五筒！」而非「中間一點紅！」")
    parser.add_argument("--mandarin-only", action="store_true", help="發財改用國語男聲（不用粵語男聲）")
    parser.add_argument("--tw-accent", action="store_true", help="改用台灣國語男女雙聲線")
    parser.add_argument("--no-trim", action="store_true", help="跳過 ffmpeg 自動裁切靜音")
    args = parser.parse_args()

    clips = build_clips(args.plain_names, args.mandarin_only, args.tw_accent)
    asyncio.run(generate_all(clips, trim=not args.no_trim))


if __name__ == "__main__":
    main()
