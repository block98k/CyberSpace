# CyberSpace · 赛博鱼缸与圣诞雪夜

原生微信小程序 + Canvas 2D 的本地双场景展示。鱼缸场景有纯黑背景、柔和发光线条与十四种生物的三维体积、游动和鱼鳍动作；圣诞雪夜场景有圣诞树、彩灯、飘雪、礼物和树下蹦跳庆祝的一二与布布，角色使用网络官方表情包抠出的透明 PNG 图片。

## 功能

- 蝠鲼、水母、霓虹灯鱼、小丑鱼、神仙鱼、蓝鲸、河豚、海马、狮子鱼、锦鲤、鲨鱼、斗鱼、鮟鱇鱼、螃蟹。
- 手动输入数量、步进调节、游速、光晕、微光密度与配色设置。
- 点击投饵、鱼群抢食、进食成长与单体冷却；螃蟹取食沉到缸底的鱼饵。
- 全画布游动、屏幕避让、平滑转身、头身尾惯性、长鳍波动与各物种独立动作。
- 展示区缩放、水平/垂直镜像、30/60 FPS、参数区全黑后点击唤醒、全屏长按退出，适配棱镜展示。
- 随机种子、参数与成长保存在设备本地；新增场景通过注册表和参数 schema 扩展。
- 左上角可直接切换「鱼缸 / 圣诞」两个场景；圣诞雪夜支持雪量、欢庆节奏和彩灯亮度调节。
- 圣诞场景的一二、布布各准备了 3 个官方表情包透明形象，会按时间随机自动变换；点一下角色身体也能换下一个形象。

## 运行

需要 Node.js 20 或以上，以及微信开发者工具。

```sh
npm ci
npm run setup
npm test
```

`npm run setup` 从公开模板生成本地 `project.config.json`，默认使用微信测试标识。随后用微信开发者工具导入本仓库目录。

需要连接自己的小程序账号时，在本地设置 `WECHAT_APPID` 环境变量再执行 `npm run setup`，或修改本地生成的配置。真实配置被 Git 忽略；setup 同时启用本仓库的提交前公开检查。请保持公开模板的 `appid` 为 `touristappid`。

浏览器预览与小程序共用同一引擎：

```sh
npm run build:preview
```

打开 `preview/index.html` 查看鱼缸，`preview/christmas.html` 查看圣诞雪夜，`preview/sheet.html` 查看鱼种，`preview/manta-motion.html` 查看蝠鲼扇翼，`preview/species-motion.html` 查看各物种动作。

## 目录

```text
miniprogram/
  pages/tank/              展示、投喂、控制与本地记忆
  components/param-panel/  schema 自动生成的参数面板
  assets/christmas/        一二、布布的透明 PNG 角色图片
  engine/                 固定时间步、三维游动与绘制
  engine/scenes/          鱼缸与圣诞雪夜场景
  third-party/            第三方来源和许可声明
  utils/                  本地存储
preview/                  浏览器预览源码
scripts/                  本地配置、构建和公开源码检查
tests/                    引擎测试
project.config.example.json  脱敏的微信配置模板
```

小程序运行不需要服务器或账号系统；动画状态保留在普通 JS 对象中，不逐帧调用 `setData`。

## 检查与公开提交

```sh
npm run check
npm test
npm run build:preview
npm run check:public
```

`check:public` 检查 Git 暂存区，限制可公开的文件范围，并拦截真实微信标识、常见凭据、私钥、个人目录和私有分享令牌。提交前钩子和 CI 同样运行该检查。允许提交的具体文件列在 `scripts/public-files.json`；增加公开文件前请先审查内容，再更新该清单。

本仓库只包含运行源码、测试、预览源码、随包角色图片及必要工程说明。真实微信配置、环境文件、开发工具私有配置、截图、运行数据、历史备份与参考仓库均不纳入版本控制。生成的预览 bundle 也不提交，由构建命令生成。角色 PNG 在公开检查中只验证 PNG 签名与体积，不做文本规则扫描。

测试覆盖参数、确定性、边界、投食、成长冷却、数量同步、特效寿命、水草生成，以及圣诞雪夜的降雪、雪量同步、点击撒花与渲染。桌面预览不能替代微信真机的帧率、发热与棱镜实物检查。

## 第三方来源

运动组织参考 [Pocket Tank v0.3.9.2](https://github.com/mediacutlet/pocket-tank/tree/v0.3.9.2) 的 MIT 版本，使用 JavaScript 适配本项目的 Canvas 2D 与三维曲线。来源、适用范围和 MIT 文本保留在 `miniprogram/third-party/pocket-tank-license.js`，由小程序 app 引入。

圣诞场景中的一二、布布角色图片来自网络公开的官方表情包，已去除背景并缩为透明 PNG，仅作为本场景角色素材使用：

- 一二：[举手](https://img0.baidu.com/it/u=4064709900,604874507&fm=253&fmt=auto&app=138&f=JPEG?w=500&h=500)、[红色圣诞装](https://img2.baidu.com/it/u=1690655001,3132162663&fm=253&fmt=auto&app=138&f=JPEG?w=500&h=500)、[粉色圣诞连帽](https://img0.baidu.com/it/u=894628727,2161200756&fm=253&fmt=auto&app=138&f=JPEG?w=500&h=500)
- 布布：[站立](https://img1.baidu.com/it/u=1361224945,899251088&fm=253&fmt=auto&app=138&f=JPEG?w=500&h=650)、[开心扭屁股](https://img2.baidu.com/it/u=2277115644,1375897400&fm=253&fmt=auto&app=138&f=JPEG?w=500&h=500)、[戴帽蓝衣](https://img0.baidu.com/it/u=1328336015,355560411&fm=253&fmt=auto&app=138&f=JPEG?w=500&h=500)

原角色版权归原作者所有，正式公开或商业发布前请确认授权。
