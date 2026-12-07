"""从真实 TAP 日志生成本轮实验文档；通过 bundled Python 执行。"""
from pathlib import Path
import re
import json
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '实验5-6_缺陷跟踪与修复'
EVIDENCE = OUT / '证据'

def tap(file):
    text = (EVIDENCE / file).read_text(encoding='utf-8-sig')
    result = []
    matches = list(re.finditer(r'^( *)(ok|not ok) \d+ - (.+)$', text, re.M))
    for i, m in enumerate(matches):
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        block = text[m.end():end]
        if re.search(r'^' + ' ' * (len(m[1]) + 2) + r"type: 'suite'", block, re.M):
            continue
        result.append({'title': m[3].strip(), 'status': '通过' if m[2] == 'ok' else '失败'})
    return result

old = tap('04_原有测试_隔离数据库修复前.txt')
new = tap('05_新增用例_修复前.txt')
final = tap('07_完整回归测试.txt')
fresh = tap('09_全新安装回归测试.txt')
assert (len(old), len(new), len(final), len(fresh)) == (44, 30, 74, 74)
assert sum(r['status'] == '通过' for r in final) == 74
assert sum(r['status'] == '通过' for r in fresh) == 74
before = {r['title']: r['status'] for r in old + new}
after = {r['title']: r['status'] for r in final}

# 编号、测试数据与步骤、预期结果、关联缺陷。
specs = [
('EXP-01','查询 information_schema 中 users 的列','同时存在 home_lat 和 home_lng','D01'),
('EXP-02','POST /plots；areaMu="abc"','400；拒绝非数值面积','D02'),
('EXP-03','POST /plots；areaMu=true','400；拒绝布尔类型','D02'),
('EXP-04','POST /plots；areaMu=100000000','400；拒绝超过 DECIMAL(10,2) 上限','D02'),
('EXP-05','POST /plots；areaMu=0.001','400；拒绝无法按两位小数保存的面积','D02'),
('EXP-06','PUT /plots/:id；areaMu="abc"；再查库','400；原面积仍为2亩','D02'),
('EXP-07','POST /plots；name 为三个空格','400；拒绝空白名称','D03'),
('EXP-08','PUT /plots/:id；region 为两个空格','400；拒绝空白区域','D03'),
('EXP-09','POST /plots；纬度91，经度120','400；拒绝越界纬度','D04'),
('EXP-10','PUT /plots/:id；纬度30，经度181','400；拒绝越界经度','D04'),
('EXP-11','POST /plots；仅 latitude=30','400；坐标必须成对提供','D04'),
('EXP-12','POST /plots；面积0.01，坐标(0,0)','201；精确保留面积下界及零坐标','D02 D04'),
('EXP-13','POST /plots；名称、区域、面积合法，不传坐标','201；经纬度均为 null','D04'),
('EXP-14','DELETE /plots/2147483647','404；不存在时不报删除成功','D05'),
('EXP-15','以农户A删除农户B的地块，再查库','404；他人地块仍存在','D05'),
('EXP-16','创建关联种植记录，再删除对应地块','409；关联种植记录仍存在','D05'),
('EXP-17','删除自己无记录地块，再重复删除','首次200，重复404','D05'),
('EXP-18','两名审核员同时读取 pending，分别通过和驳回','状态码200和409各一；审计、操作日志各一条','D06'),
('EXP-19','驳回记录；comment 为501个汉字','400；记录仍为 pending','D07'),
('EXP-20','驳回记录；comment={text:"错误对象"}','400；拒绝对象类型','D07'),
('EXP-21','驳回记录；comment 为500个汉字','200；上界意见可以保存','D07'),
('EXP-22','驳回记录；不提供 comment','400；要求驳回理由','D07'),
('EXP-23','对 approved 记录再次执行通过','400；仅允许审核 pending','D06'),
('EXP-24','在写 operation_logs 时注入异常','500；状态仍 pending；审计为0条','D06'),
('UI-01','注册位置为 null，调用 useProfileLocation','经纬度均为 null；提示未保存','D08'),
('UI-02','加载 latitude/longitude 为 null 的地块','编辑页仍保留 null','D08'),
('UI-03','注册位置为(0,0)，调用 useProfileLocation','合法零坐标保持为0','D08'),
('UI-04','原位置(30,120)，切换至缺失的注册位置','清除旧坐标，均为 null','D08'),
('UI-05','调用 useGps，捕获 wx.getLocation 参数','type 必须为 wgs84','D09'),
('UI-06','合法名称位置，面积="abc"，点击提交','请求次数为0；前端拦截','D02'),
]
spec_map = {s[0]: s for s in specs}

defect_rows = [
('D01','新建数据库缺少用户位置字段','高','数据库',
 '导入原 schema.sql 和 seed.sql，执行注册或读取个人资料。接口返回500，日志显示 Unknown column home_lat；原有测试因此出现3项直接失败和4项连带失败。',
 '初始化与迁移脚本均未定义 home_lat、home_lng，但注册和资料接口已经使用这两个字段。',
 '在 schema.sql 中补齐两个可空 DECIMAL(10,7) 字段；迁移脚本通过 information_schema 检查后按需添加。',
 'EXP-01、原有核心接口08、09、11、13—16；迁移连续执行两次；全新库完整回归。',
 'database/schema.sql；database/migrate_midterm_schema.sql'),
('D02','地块面积缺少数值与精度校验','高','后端及前端',
 '新增面积为 abc、true、0.001 时原接口均返回201；100000000 返回500；修改 abc 返回200。前端也会发送 abc 面积的请求。',
 '仅判断 Number(areaMu)<=0，NaN 不满足比较条件，布尔值会转换为1；未检查数据库范围和两位小数精度。',
 '服务端限制输入类型、有限数值、0.01至99999999.99范围和两位小数；前端提交同步检查有限值与范围。',
 'EXP-02—06、EXP-12、UI-06；非法值返回400或在前端拦截，合法0.01通过。',
 'server/src/routes/plots.js；miniprogram/pages/plot/index.js'),
('D03','空白地块名称和区域可以入库','中','地块管理',
 '新增 name 为三个空格返回201；修改 region 为两个空格返回200。',
 '新增仅做真假判断，修改没有文本内容校验，空格字符串会被视为已填写。',
 '新增和修改共用校验函数，名称与区域要求非空字符串且不超过100字，保存时 trim。',
 'EXP-07、EXP-08均由失败转为通过；原有正常新增和修改测试通过。',
 'server/src/routes/plots.js'),
('D04','地块新增和编辑绕过坐标校验','中','位置数据',
 '新增纬度91、只填纬度，或修改经度181，原接口仍返回201或200。',
 '只有单独的位置接口调用坐标验证，地块新增和普通修改接口直接保存坐标。',
 '两条写入路径复用 coordinates；允许两个坐标同时为空，拒绝单独缺失、空字符串、非法类型或越界值。',
 'EXP-09—13；非法位置返回400，(0,0)及双 null 按设计保留。',
 'server/src/routes/plots.js'),
('D05','地块删除结果不准确且缺少冲突提示','中','地块管理',
 '删除不存在或他人地块返回200；重复删除也返回200；删除已有种植记录的地块因外键限制返回500。',
 '未检查 DELETE 的 affectedRows；未将外键约束错误转换为可理解的业务冲突。',
 '受影响行数为0时返回404；关联记录限制返回409并提示不能删除，保留已有业务数据。',
 'EXP-14—17；同时检查他人地块与关联记录仍存在。',
 'server/src/routes/plots.js'),
('D06','并发审核会重复通过并覆盖结果','高','审核事务',
 '通过屏障让两名审核员同时读到 pending，再分别发起通过与驳回。原实现两个请求均返回200，未做到一次性状态迁移。',
 '状态检查在事务之前，UPDATE 只按 id 更新；两个请求能先后覆盖同一记录并分别写审计。',
 '事务 UPDATE 增加 status=pending 条件；检查 affectedRows，失败者回滚并返回409，成功者继续写审计与操作日志。',
 'EXP-18证明200与409各一个且审计、日志各一条；EXP-23验证重复审核；EXP-24验证异常整体回滚。',
 'server/src/routes/reviews.js'),
('D07','审核意见缺少长度和类型检查','中','审核输入',
 '501字意见触发数据库错误返回500；对象型意见被转换为字符串并审核成功。',
 '使用 String 强制转换输入，未检查 audit_records.comment 的500字限制。',
 '进入查询与事务前限制为字符串且不超过500字；继续要求驳回意见去除空格后非空。',
 'EXP-19—22；非法输入返回400；500字意见正常保存；空意见驳回仍被拒绝。',
 'server/src/routes/reviews.js'),
('D08','前端把缺失位置显示成零坐标','中','小程序页面',
 '注册位置为 null 时选择注册位置，或打开无坐标地块编辑页，原逻辑将 null 转为0；切换来源也可能保留不应使用的位置。',
 'Number(null)为0，单纯检查 Number.isFinite 无法区分缺失值与合法零值。',
 '增加原始类型、空值、范围检查；缺失位置显式设为 null 并提示补充；合法(0,0)继续允许。',
 'UI-01—04页面逻辑回归通过；微信开发者工具和真机交互尚未实测。',
 'miniprogram/pages/plot/index.js'),
('D09','GPS坐标系与后端约定不一致','中','小程序定位',
 '调用 useGps 捕获定位参数，原实现请求 gcj02，而后端位置规则和天气接口使用 WGS84。',
 '前后端采用不同坐标系，且该页面没有执行转换。',
 '将本页 wx.getLocation 的 type 改为 wgs84，与已有接口约定一致。',
 'UI-05验证传参为 wgs84；真实设备定位精度及权限流程待真机验证。',
 'miniprogram/pages/plot/index.js'),
]

project = '''# 田参谋项目初稿说明

本次实验基于已有“田参谋——农业作物智能决策微信小程序”，未另建替代项目。修复前基线提交为 `9aa51943b8b09235aca077f4c51d5347980aa2e7`，初稿已封存为 `项目初稿_修复前.zip`。主工作区保存修复后源码，另提供 `项目源码_修复后.zip`。

## 功能范围

农户可注册登录、维护个人资料、管理地块、填写种植记录、获取规则推荐、查看行情和天气风险；农技员可审核记录；管理员可查看区域统计。项目另有农技问答、种养结合和嫁接参考页面。上述为已有实现范围，不表示本轮逐项通过端到端验收。

## 架构与数据

微信小程序使用 JavaScript、WXML、WXSS，通过统一请求工具调用 Express API；后端使用 mysql2 访问 MySQL。主要表包括 users、plots、plant_records、crops、market_data、audit_records、operation_logs 和 linkage_posts。种植记录流程为草稿→待审核→通过或驳回；驳回后允许修改并重新提交。只有审核通过的记录进入相关区域统计。

`miniprogram/` 保存页面与工具；`server/src/` 保存接口和服务；`server/test/` 保存自动化用例；`database/` 保存初始化、种子和迁移；`docs/` 保存原有设计资料；`screenshots/` 为历史运行截图，未作为本次真机实测证据。

## 安装运行

1. 准备 Node.js 和 MySQL。本轮实际使用 Node.js 22.20.0、MySQL 5.7.43，独立实例监听本机3307端口。
2. 新库依次执行 `database/schema.sql`、`database/seed.sql`、`database/linkage.sql`。旧库使用 `database/migrate_midterm_schema.sql`，不要重新导入初始化或种子脚本。
3. 在 `server/` 执行 `npm install`，参照 `.env.example` 配置数据库，再执行 `npm start`。访问 `/api/health` 检查服务。
4. 微信开发者工具导入 `miniprogram/`，设置可访问的后端地址。真机需要电脑局域网地址，不能使用手机自己的127.0.0.1。
5. 在独立测试库执行 `npm test`；本轮新增用例会创建临时测试记录并按ID清理，旧用例主要使用事务回滚。

## 现阶段边界

课程演示采用用户ID请求头鉴权，尚未替换为正式会话机制；市场种子数据是模拟数据；天气与识别依赖外部服务。本轮外部服务使用响应桩，页面使用Node虚拟机模拟wx对象，未执行微信真机、弱网、真实云端、压力和上线安全验收。
'''
(OUT / '01_项目初稿说明.md').write_text(project, encoding='utf-8')

ledger = []
for i, item in enumerate(old, 1):
    title = item['title']
    if re.match(r'^\d{2} ', title):
        module, source = '核心接口', 'server/test/core-api.test.js'
    elif '行情' in title or '同比' in title or '趋势' in title or '同年' in title or '展示层' in title:
        module, source = '市场行情', 'server/test/market.test.js'
    elif '表单' in title or '真实文件上传' in title:
        module, source = '识别及种植记录', 'server/test/records-recognition.test.js'
    elif '统计' in title or '图表' in title or '面积按' in title:
        module, source = '区域统计', 'server/test/statistics.test.js'
    else:
        module, source = '天气与预警', 'server/test/weather.test.js'
    matched = [f for f in (ROOT / 'server/test').glob('*.test.js') if title in f.read_text(encoding='utf-8-sig')]
    assert len(matched) == 1, title
    source = matched[0].relative_to(ROOT).as_posix()
    module = {'core-api.test.js': '核心接口', 'market.test.js': '市场行情',
      'records-recognition.test.js': '识别及种植记录', 'statistics.test.js': '区域统计',
      'weather.test.js': '天气与预警'}[matched[0].name]
    ledger.append({'编号': f'BASE-{i:02}', '模块': module, '测试项': title,
      '前置条件': '数据库测试需隔离MySQL及种子数据；纯逻辑测试使用文件内夹具',
      '步骤与数据': f'执行 {source} 中同名 test；具体请求体、夹具与断言见随包测试源码',
      '预期结果': title, '修复前': item['status'], '修复后': after[title], '新库回归': '通过', '源码': source})
for item in new:
    id = item['title'].split()[0]
    _, steps, expected, defects = spec_map[id]
    source = 'server/test/experiment-plot-ui.test.js' if id.startswith('UI') else 'server/test/experiment-defects.test.js'
    ledger.append({'编号': id, '模块': '前端页面逻辑' if id.startswith('UI') else '数据库与接口', '测试项': item['title'],
      '前置条件': 'VM加载真实页面脚本，以模拟wx和request记录行为' if id.startswith('UI') else '隔离MySQL；农户A/B、农技员A/B；使用本测试创建的地块及记录',
      '步骤与数据': steps, '预期结果': expected, '修复前': item['status'], '修复后': after[item['title']],
      '新库回归': '通过', '缺陷': defects, '源码': source})
(OUT / '测试执行台账.json').write_text(json.dumps(ledger, ensure_ascii=False, indent=2), encoding='utf-8')

testmd = ['# 测试用例设计与执行记录', '',
 '执行日期：2026-11-16（北京时间）。共74个自动化测试项，包含原有44项与新增30项。一个测试项可能包含多个断言；74不表示接口数或断言总数。', '',
 '方法：等价类、边界值、权限边界、状态迁移、并发控制、事务故障注入及回归测试。使用真实HTTP和隔离MySQL验证后端；天气与识别云端为响应桩；页面测试为Node VM，不计作真机测试。', '',
 '通过标准：状态码、响应数据及用例明确检查的数据库状态满足断言，且无取消或跳过。修复前失败按根因合并为9个缺陷，不将一条失败测试等同于一个独立缺陷。', '',
 '## 执行汇总', '', '| 批次 | 总数 | 通过 | 失败 | 说明 |', '|---|---:|---:|---:|---|',
 '| 原有用例修复前 | 44 | 37 | 7 | 其中4项由注册失败连带触发 |',
 '| 新增用例修复前 | 30 | 7 | 23 | 缺陷复现 |',
 '| 修复后完整回归 | 74 | 74 | 0 | 旧库迁移路径 |',
 '| 修复后新库回归 | 74 | 74 | 0 | 全新安装路径 |', '',
 '## 新增用例的通用前置条件', '',
 '后端测试使用临时农户和农技员；默认地块请求为 name=回归地块、region=四川、areaMu=2，其余字段按用例覆盖；审核对象默认是 pending 的番茄种植记录。HTTP头由测试使用真实临时用户ID生成。结束后只清理本测试创建的数据。前端通过VM加载实际页面代码，捕获wx和request参数。', '',
 '## 完整用例台账', '']
for row in ledger:
    testmd += [f"### {row['编号']} {row['测试项']}", '',
      f"- 模块：{row['模块']}。前置：{row['前置条件']}。",
      f"- 操作与数据：{row['步骤与数据']}。", f"- 预期：{row['预期结果']}。",
      f"- 执行：修复前{row['修复前']}；修复后{row['修复后']}；全新安装{row['新库回归']}。",
      f"- 源码：`{row['源码']}`；缺陷：{row.get('缺陷', '原有回归项，见D01及代码断言')}。", '']
testmd += ['## 尚未执行的验收用例', '',
 '| 编号 | 前置与操作 | 预期 | 本轮状态 |', '|---|---|---|---|',
 '| MAN-01 | 微信开发者工具导入项目，注册登录并切换角色 | 正确进入对应页面 | 未执行 |',
 '| MAN-02 | 真机允许和拒绝定位权限，新增及编辑地块 | 正确定位或提示补充；不产生伪零坐标 | 未执行 |',
 '| MAN-03 | 使用有效云端配置上传真实图片与音频 | 返回可确认候选；失败保留手动入口 | 未执行 |',
 '| MAN-04 | 联网获取真实天气并断网重试 | 数据来源正确；失败提示可理解 | 未执行 |',
 '| MAN-05 | 手机与后端弱网下保存、提交和审核 | 无重复提交、无丢失反馈 | 未执行 |',
 '| MAN-06 | 全角色页面操作、统计展示及小屏幕适配 | 交互、数值与布局符合设计 | 未执行 |', '',
 '未执行项不纳入74项自动化测试通过率。未进行压力测试，也未生成真实云服务或真机截图。']
(OUT / '02_测试用例设计与执行记录.md').write_text('\n'.join(testmd), encoding='utf-8')

defectmd = ['# 缺陷跟踪与修复记录', '',
 '采用本地Markdown和JSON台账跟踪，图片中的Jira等工具为可选项，本次未创建外部项目。发现、复现、修复、回归均发生于2026-11-16；不虚构成员个人工作量或审批记录。', '',
 '状态流转：新建 → 已复现 → 已定位 → 已修复 → 自动化回归通过。D08与D09仍保留真机验收事项。严重程度“高”表示核心流程受阻或数据一致性问题，“中”表示校验、反馈或位置准确性问题。', '']
for d in defect_rows:
    id, title, severity, module, repro, cause, fix, verify, files = d
    defectmd += [f'## {id} {title}', '', f'- 严重程度：{severity}；模块：{module}；状态：已修复，自动化回归通过。',
      f'- 复现步骤与修复前实际结果：{repro}', f'- 原因：{cause}', f'- 修复：{fix}',
      f'- 回归依据：{verify}', f'- 修改文件：{files}',
      '- 证据：04_原有测试_隔离数据库修复前.txt、05_新增用例_修复前.txt、07_完整回归测试.txt、09_全新安装回归测试.txt。', '']
defectmd += ['## 环境问题与未完成事项', '',
 '初始沙箱连接本机3306出现EACCES，允许连接后得到ECONNREFUSED，表示当时本机数据库未监听。另建只监听127.0.0.1:3307的临时MySQL实例后完成测试。这两次环境失败单列留痕，不算作产品缺陷或最终回归结果。', '',
 '演示用户ID鉴权不等于正式会话认证；真实云服务、微信真机、弱网和压力测试仍需后续验收。未给这些事项虚构关闭记录。']
(OUT / '03_缺陷跟踪与修复记录.md').write_text('\n'.join(defectmd), encoding='utf-8')

# Word正文：清晰的分页与固定结构，完整74条台账另附Markdown/JSON。
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.5), Inches(11)
sec.top_margin = sec.bottom_margin = Inches(.7)
sec.left_margin = sec.right_margin = Inches(.75)
sec.header_distance = sec.footer_distance = Inches(.3)
for name in ['Normal', 'Title', 'Subtitle', 'Heading 1', 'Heading 2', 'Heading 3']:
    style = doc.styles[name]
    style.font.name = 'Microsoft YaHei'
    style._element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'), 'Microsoft YaHei')
    style.font.color.rgb = RGBColor(0, 0, 0)
doc.styles['Normal'].font.size = Pt(10.5)
doc.styles['Normal'].paragraph_format.line_spacing = 1.18
doc.styles['Normal'].paragraph_format.space_after = Pt(7)
for name, size in [('Title', 24), ('Heading 1', 16), ('Heading 2', 12)]:
    doc.styles[name].font.size = Pt(size)
    doc.styles[name].paragraph_format.space_after = Pt(9)
    doc.styles[name].paragraph_format.space_before = Pt(8)
header = sec.header.paragraphs[0]
header.text = '田参谋    第5和6次实验    缺陷跟踪与修复'
header.runs[0].font.size = Pt(8)
footer = sec.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
footer.add_run('第 ')
field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'), 'PAGE'); footer._p.append(field)
footer.add_run(' 页')

def p(text):
    return doc.add_paragraph(text)
def h(text, level=1):
    return doc.add_heading(text, level)
def page():
    doc.add_page_break()
def table(headers, rows, widths, size=9):
    t = doc.add_table(rows=1, cols=len(headers)); t.alignment = WD_TABLE_ALIGNMENT.CENTER; t.autofit = False
    for col, w in zip(t.columns, widths): col.width = Inches(w)
    for i, text in enumerate(headers): t.rows[0].cells[i].text = text
    for row in rows:
        cells = t.add_row().cells
        for i, value in enumerate(row): cells[i].text = str(value)
    tblPr = t._tbl.tblPr
    borders = OxmlElement('w:tblBorders')
    for edge in ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']:
        el = OxmlElement('w:' + edge); el.set(qn('w:val'), 'single'); el.set(qn('w:sz'), '4'); el.set(qn('w:color'), 'D9D9D9'); borders.append(el)
    tblPr.append(borders)
    for ri, row in enumerate(t.rows):
        trPr = row._tr.get_or_add_trPr(); trPr.append(OxmlElement('w:cantSplit'))
        if ri == 0: trPr.append(OxmlElement('w:tblHeader'))
        for ci, cell in enumerate(row.cells):
            cell.width = Inches(widths[ci]); cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            tcPr = cell._tc.get_or_add_tcPr()
            shade = OxmlElement('w:shd'); shade.set(qn('w:fill'), 'DCE6F1' if ri == 0 else 'FFFFFF'); tcPr.append(shade)
            margins = OxmlElement('w:tcMar')
            for side in ['top', 'bottom', 'left', 'right']:
                el = OxmlElement('w:' + side); el.set(qn('w:w'), '80'); el.set(qn('w:type'), 'dxa'); margins.append(el)
            tcPr.append(margins)
            for paragraph in cell.paragraphs:
                paragraph.paragraph_format.space_after = Pt(2)
                paragraph.paragraph_format.space_before = Pt(2)
                paragraph.paragraph_format.line_spacing = 1.05
                if ci == 0: paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
                for run in paragraph.runs:
                    run.font.size = Pt(size); run.bold = ri == 0
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    return t

doc.add_paragraph('田参谋缺陷跟踪与修复实验报告', 'Title')
p('第5和6次实验课    第3组 共4人    2026年11月16日')
p('本报告依据任务图片中的三项要求，提交项目初稿、测试用例及执行结果、缺陷修复记录。实验基于已有农业作物智能决策微信小程序，完成真实代码修复和隔离数据库回归，相关源码、日志及可编辑台账随报告一并交付。')
h('一 实验结果')
p('本次整理并修复9个缺陷，新增30个测试项。原有44项与新增30项共74项测试，在旧库迁移和全新安装两条路径上均全部通过。60个业务与测试JavaScript文件通过语法检查。微信真机和外部云服务实测未执行，不纳入上述通过率。')
table(['任务要求', '对应成果', '完成情况'], [
 ['完整项目初稿','修复前基线ZIP、项目说明与修复后源码ZIP','已整理'],
 ['测试设计和执行','74项执行台账、30项新增测试源码、原始TAP日志','已执行'],
 ['缺陷修复和记录','9项缺陷台账、5个功能代码文件修改、修复补丁','已完成自动化回归']
], [1.35,4.15,1.5], 9.5)
h('二 实验目的')
p('掌握从项目基线到缺陷复现、根因定位、代码修复和回归验证的完整过程；使用边界值、权限、状态迁移与并发测试发现正常流程测试遗漏的问题；使每个修复结论能够对应到具体用例和原始结果。')
h('三 实验信息')
p('项目名称为田参谋——农业作物智能决策微信小程序。组别采用任务图片中的第3组4人信息；未按成员姓名编造分工或个人工作量。实验执行日期以本轮实际日期为准，不把图片中的历史作业日期写成执行日期。')

page(); h('四 项目初稿与运行结构')
p('修复前基线来自当前工作区对应提交9aa51943b8b09235aca077f4c51d5347980aa2e7。初稿ZIP保存修改前的完整已跟踪工程文件，修复后ZIP包含代码、测试及运行资料。源码包不包含本地.env、数据库数据目录、node_modules或第三方密钥。')
table(['目录', '职责'], [
 ['miniprogram','原生微信小程序页面、统一请求、定位与展示工具'],
 ['server/src','Express接口、角色校验、规则服务与数据库访问'],
 ['server/test','原有44项和本轮新增30项自动化测试'],
 ['database','表结构、种子数据、种养结合表及旧库迁移'],
 ['docs 与 screenshots','原有设计和阶段资料；截图属于历史资料']
], [1.5,5.5], 10)
h('主要业务流程', 2)
p('农户维护地块并填写种植记录，草稿提交后进入待审核状态；农技员通过或驳回，驳回后允许修改重提；管理员统计审核通过的记录。推荐、行情与天气提供辅助信息，语音及图片识别支持表单录入。')
h('本地运行步骤', 2)
for text in ['1  新库依次导入schema.sql、seed.sql、linkage.sql；旧库执行migrate_midterm_schema.sql，避免重复导入种子。',
 '2  在server目录安装npm依赖，按.env.example配置数据库，执行npm start并检查/api/health。',
 '3  微信开发者工具导入miniprogram目录并配置可访问的后端地址，真机使用电脑局域网地址。',
 '4  使用独立测试库运行npm test。按本报告复现实验时，可使用scripts/run-experiment.ps1指定实验库。']:
    p(text)
h('本轮环境', 2)
p('Windows、PowerShell、Node.js 22.20.0、MySQL 5.7.43、项目现有npm依赖。隔离实例仅监听127.0.0.1:3307，分别使用agriculture_experiment_56和agriculture_experiment_56_fresh两个数据库，完成后关闭实例。')

page(); h('五 测试策略与执行统计')
p('采用Node内置测试运行器执行测试。后端请求经过真实Express和真实MySQL；涉及天气与百度识别的云端响应由测试桩提供；小程序测试加载真实页面脚本并模拟wx环境。这能验证本轮代码行为，但不能代替设备、权限和网络环境验收。')
table(['测试设计方法','重点覆盖'],[
 ['等价类与边界值','非数值、布尔值、极小面积、超上限、空白文本、坐标边界、500及501字意见'],
 ['权限与数据归属','自己的地块、他人的地块、未登录和伪造角色头'],
 ['状态与事务','草稿提交、重复审核、驳回重提、写操作日志失败时整体回滚'],
 ['并发控制','强制两个请求同时读到待审核状态，检查只有一次状态迁移及审计'],
 ['兼容与安装','旧库迁移重复执行、全新库初始化、原有功能回归']
], [1.6,5.4], 9.5)
table(['执行批次','总数','通过','失败','取消或跳过'],[
 ['原有用例 修复前',44,37,7,0], ['新增用例 修复前',30,7,23,0],
 ['修复后完整回归',74,74,0,0], ['修复后全新安装',74,74,0,0]
], [2.6,1,1,1,1.4], 10)
p('在可运行的隔离库上，修复前合计44/74项通过，通过率59.46%；修复后为74/74项，通过率100%。原有7项失败中，3项直接涉及缺失字段，4项为注册失败导致的后续用例连带失败。该通过率只针对本轮自动化测试集合。')
p('首次在默认环境执行时，3306连接先被沙箱限制，允许访问后确认没有数据库监听。两次环境失败单独保存，不与产品缺陷混算。启动隔离实例后再执行正式基线测试。')
p('详细输入、前置条件、逐项结果见02_测试用例设计与执行记录.md和测试执行台账.json。原有测试保留原断言；新增测试与缺陷编号一一关联。')

page(); h('六 新增测试用例设计')
p('默认前置条件为已登录测试农户、合法名称和区域、面积2亩；接口以/api为前缀。审核默认对象为待审核种植记录。表中400为参数错误、404为不存在或无权访问、409为业务冲突。')
for start, end in [(0,15),(15,30)]:
    if start:
        page(); h('六 新增测试用例设计续')
        p('并发测试用两名真实临时审核员与数据库事务；故障注入仅发生在测试连接；UI用例采用页面逻辑模拟，不代表真机验收。')
    rows = []
    for id, steps, expected, defects in specs[start:end]:
        item = next(v for v in new if v['title'].startswith(id + ' '))
        rows.append([id, steps, expected, item['status'] + '→通过'])
    table(['编号','输入与操作','预期结果','前后结果'], rows, [.75,2.65,2.65,.95], 8.5)

for start in [0,3,6]:
    page(); h('七 缺陷修复记录' + ('' if start == 0 else '续'))
    if start == 0:
        p('缺陷按根因合并，共9项：高严重程度3项、中严重程度6项。状态均为已复现、已定位、已修复、自动化回归通过；前端两项继续保留真机验证事项。')
    for d in defect_rows[start:start+3]:
        id, title, severity, module, repro, cause, fix, verify, files = d
        h(f'{id} {title}', 2)
        p(f'严重程度：{severity}。{repro}')
        p('根因及修复：' + cause + fix)
        p('回归依据：' + verify)

page(); h('八 回归验证与验收结论')
p('修复后，数据库迁移连续执行两次均成功。随后对迁移后的旧库执行全部74项测试，再用修复后的SQL新建第二个数据库并重复完整测试，两轮均74项通过、0失败、0取消、0跳过。语法检查覆盖miniprogram、server/src、server/test中的60个JavaScript文件，结果全部通过。')
h('关键验证结果', 2)
p('并发审核不再出现两个请求都成功的情况；成功请求与冲突请求分别返回200和409，数据库只有一条审核记录和一条操作日志。写操作日志故障时，状态更新及审核记录一起回滚。地块非法输入在入库前返回400；他人或不存在地块删除返回404；关联记录限制返回409。')
h('本轮验收边界', 2)
table(['事项','本轮结论'],[
 ['源码与SQL修复','已完成并通过两种安装路径回归'],
 ['前端位置与提交逻辑','已通过VM逻辑测试，设备运行待验'],
 ['真实天气及语音图片服务','采用模拟响应，真实云端调用待验'],
 ['真机定位与权限交互','未执行，建议按MAN-01至MAN-06补测'],
 ['弱网 压力 正式鉴权','未做上线验收；演示用户ID鉴权仍为已知限制']
], [2.25,4.75], 9.5)
h('实验总结', 2)
p('本轮发现正常流程测试无法充分覆盖安装一致性、异常输入与并发状态迁移。通过保存修复前快照、先复现再修改、用失败用例验证修复，建立了可追溯的缺陷处理记录。后续应把真机与真实外部服务验收纳入交付流程，同时将当前演示鉴权替换为正式会话机制。')
h('提交材料索引', 2)
p('实验报告提供Word与PDF；01文件说明项目初稿；02文件和JSON台账列出全部用例；03文件保存缺陷详情；证据目录保存要求截图、环境记录、修复前后日志、语法检查与补丁；两个源码ZIP分别用于比较修复前与修复后版本。')

doc.core_properties.title = '田参谋缺陷跟踪与修复实验报告'
doc.core_properties.subject = '第5和6次实验 项目测试 缺陷修复 回归验证'
doc.core_properties.author = '第3组'
# 清除默认模板可能继承的标题装饰线。
for element in list(doc.styles.element.iter(qn('w:pBdr'))) + list(doc.element.iter(qn('w:pBdr'))):
    element.getparent().remove(element)
doc.styles['Title'].font.underline = False
doc.save(OUT / '第5和6次实验报告.docx')
print('已生成Word报告、项目说明、74项测试台账、9项缺陷记录')
