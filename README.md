# Dollar-Cost Averaging Calculator

定投回测工具 - 基于 Yahoo Finance 历史数据的定投策略模拟与收益分析

## 项目简介

本项目提供一个 Web 界面，用于回测不同资产的定投（Dollar-Cost Averaging, DCA）策略。用户可选择资产、日期区间、定投周期（月度/周度）和金额，系统将基于真实历史价格数据计算收益率、回撤等关键指标，并提供可视化图表。

**线上访问**：[https://kunkka.spailab.com/dollar-cost-averaging](https://kunkka.spailab.com/dollar-cost-averaging)

## 技术栈

- **前端**: Next.js 14, TypeScript, React, Tailwind CSS, Recharts
- **后端**: Next.js API Routes, better-sqlite3
- **数据源**: Yahoo Finance API (Adjusted Close 复权价格)
- **数据库**: SQLite (本地文件存储)
- **部署**: PM2 + Caddy

## 支持资产

| Ticker | 名称 | 类型 |
|--------|------|------|
| BTC-USD | Bitcoin | Crypto |
| ETH-USD | Ethereum | Crypto |
| SPY | SPDR S&P 500 ETF | ETF |
| QQQ | Invesco QQQ Trust | ETF |
| GLD | SPDR Gold Trust | ETF |
| BND | Vanguard Total Bond Market ETF | ETF |

## 快速开始

### 安装依赖

```bash
npm install
```

### 数据初始化

```bash
# 摄取 2025 年数据
npm run ingest-2025

# 检查数据覆盖
npm run check-db
```

### 本地开发

```bash
npm run dev
# 访问 http://localhost:3000/dollar-cost-averaging
```

**注意**：项目配置了 `basePath: '/dollar-cost-averaging'`，所有路由都需要此前缀。

### 构建与生产运行

```bash
# 构建
npm run build

# PM2 启动
pm2 start ecosystem.config.js
pm2 save
```

## 数据维护命令

| 命令 | 说明 |
|------|------|
| `npm run check-db` | 检查数据库覆盖情况 |
| `npm run ingest-2025` | 快速摄取 2025 年数据 |
| `npm run daily-update` | 拉取最近 10 天数据（日更） |
| `npm run backfill` | 单次历史回填（每个 ticker 1 个窗口） |
| `npm run backfill-loop 5` | 循环回填（每个 ticker N 个窗口） |
| `npm run cron:daily` | Cron 友好的日更脚本（带重试） |
| `npm run cron:backfill` | Cron 友好的慢速回填脚本 |
| `npm run db:summary` | 输出数据库摘要统计 |

## API 文档

### 获取资产列表

```http
GET /dollar-cost-averaging/api/assets
```

### 查询价格数据

```http
GET /dollar-cost-averaging/api/prices?ticker=BTC-USD&start=2025-01-01&end=2025-12-25
```

参数：
- `ticker` (必需): 资产代码
- `start` (必需): 开始日期 (YYYY-MM-DD)
- `end` (必需): 结束日期 (YYYY-MM-DD)

## 项目结构

```
dollar-cost-averaging/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── page.tsx           # 主页面
│   │   └── api/               # API Routes
│   ├── components/            # React 组件
│   │   └── DCAPrototype.tsx  # 主计算器组件
│   ├── lib/                   # 核心逻辑
│   │   ├── db/               # 数据库层
│   │   └── ingest/           # 数据抓取
│   └── utils/                # 工具函数
├── scripts/                  # 运维脚本
├── data/                     # SQLite 数据库（不提交 Git）
├── ecosystem.config.js       # PM2 配置
└── next.config.js           # Next.js 配置
```

## 部署说明

详见 [DEPLOYMENT.md](./DEPLOYMENT.md) 和 [OPS.md](./OPS.md)

## 许可证

本项目仅供内部使用。

## 维护者

SIGNALPLUS Team

**最后更新**: 2025-12-25
