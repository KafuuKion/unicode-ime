from pathlib import Path
import re,json
root=Path(__file__).resolve().parents[2]
pattern=re.compile(r'^\s*("(?:[^"\\]|\\.)*")\s*=\s*("(?:[^"\\]|\\.)*");',re.M)
def read(path):return {json.loads(m[1]):json.loads(m[2]) for m in pattern.finditer(path.read_text())}
extras={
'%lld warnings':('%lld条提示','%lld件の警告'),
'Escape Encode · %@':('转义编码·%@','エスケープをエンコード・%@'),
'Escape Decode · %@':('转义解码·%@','エスケープをデコード・%@'),
'Current tool, %@':('当前工具：%@','現在のツール：%@'),
'Opens %@':('打开%@','%@を開く'),
'Accent %@':('重音%@','アクセント%@'),
'Pending %@ accent':('待输入的%@重音','%@アクセントを入力待ち'),
'Add %@ to favorites':('将%@加入收藏','%@をお気に入りに追加'),
'Remove %@ from favorites':('将%@移出收藏','%@をお気に入りから削除'),
'Exposed text:\n\n%@\n\nResult:\n\n%@\n\n%@':('可读取的文本：\n\n%@\n\n结果：\n\n%@\n\n%@','取得したテキスト：\n\n%@\n\n結果：\n\n%@\n\n%@'),
'Apply uses Selection, then the sentence at the cursor, then a confirmed Field preview. %@':('「应用」依次使用选区、光标所在句子或确认后的输入框预览。%@','「適用」は選択範囲、カーソル位置の文、確認後の入力欄プレビューの順に使用します。%@'),
'Copies and removes the exposed selected text':('复制并删除可读取的选中文本','取得できる選択テキストをコピーして削除します'),
'Copies the exposed selected text':('复制可读取的选中文本','取得できる選択テキストをコピーします'),
'Reads and inserts clipboard text only when activated':('仅在点按时读取并插入剪贴板文本','操作したときだけクリップボードを読み取り、テキストを挿入します'),
'Applies the current tool to Selection, Sentence, or confirmed Field text':('将当前工具应用于选区、句子或已确认的输入框文本','現在のツールを選択範囲・文・確認済みの入力欄テキストに適用します'),
'Opens favorite text styles':('打开已收藏的文本样式','お気に入りの文字スタイルを開きます'),
'Reapplies the last successful operation to a newly resolved target':('对当前目标重复上次成功的操作','現在の対象を確認し、前回成功した操作を繰り返します'),
'Double-tap or swipe down to open the utility panel':('双击或向下滑动以打开工具面板','ダブルタップまたは下にスワイプしてツールパネルを開きます'),
'Touch and hold to delete repeatedly':('按住以连续删除','長押しすると連続して削除します'),
'Tap for space; hold about 350 milliseconds and drag horizontally to move the cursor':('点按输入空格，按住约350毫秒后横向拖动可移动光标','タップでスペースを入力します。約350ミリ秒長押しして左右にドラッグするとカーソルが動きます'),
'Tap for Return; hold to insert U+2028 as a visual line-break fallback':('点按换行，按住可插入U+2028作为显示换行的替代','タップで改行します。長押しすると表示用の改行としてU+2028を挿入します'),
'Inserts Return':('插入换行','改行を挿入します'),
'Insert U+2028 Line Separator':('插入U+2028行分隔符','U+2028行区切りを挿入'),
'Inserted U+2028. Receiving apps may preserve, replace, reject, or render it differently.':('已插入U+2028。接收文本的App可能保留、替换、拒绝或以不同方式显示它。','U+2028を挿入しました。受け取るアプリにより、保持・置換・拒否・表示が異なる場合があります。'),
'Off by default and suppressed in URL, email, numeric, phone, and web-search fields':('默认关闭，在URL、邮箱、数字、电话和网页搜索输入框中禁用','初期設定ではオフです。URL・メール・数値・電話・ウェブ検索の入力欄では無効になります'),
'Option Shift layer':('Option+Shift层','Option+Shiftレイヤー'), 'Option layer':('Option层','Optionレイヤー'), 'space':('空格','スペース'), 'On':('已开启','オン'), 'Selected':('已选中','選択中'), 'Send':('发送','送信'), 'Search':('搜索','検索'), 'Go':('前往','開く'), 'Done':('完成','完了'), 'Next':('下一项','次へ'), 'Join':('加入','参加'), 'Continue':('继续','続ける'), 'Route':('路线','経路'), 'Emergency':('紧急呼叫','緊急通報')
}
# Copy the exact diagnostic translations already used by the host for shared conversion errors.
for i,locale in enumerate(['zh-Hans','ja']):
 target=root/'Unicode IME Keyboard'/f'{locale}.lproj/Localizable.strings'
 data=read(target)
 host=read(root/'Unicode IME'/f'{locale}.lproj/Localizable.strings')
 for key,value in host.items():
  if key.startswith(('Invalid percent escape:','Percent escapes do not','Invalid Unicode escape:','Invalid domain name:','The domain','Only a domain','UTS #46','The ASCII domain','An ASCII label','An A-label','Punycode ')):data[key]=value
 for key,values in extras.items():data[key]=values[i]
 if locale=='zh-Hans':
  for key,value in data.items():
   value=re.sub(r'(?<=[\u3400-\u9fff]) +(?=[A-Za-z0-9])','',value)
   data[key]=re.sub(r'(?<=[A-Za-z0-9]) +(?=[\u3400-\u9fff])','',value).replace('“','「').replace('”','」')
 target.write_text('\n'.join(json.dumps(key,ensure_ascii=False)+' = '+json.dumps(value,ensure_ascii=False)+';' for key,value in sorted(data.items()))+'\n')
