# 上线与运维说明

## 服务概览

**项目名称**: Dollar-Cost Averaging Calculator
**访问地址**: https://kunkka.spailab.com/dollar-cost-averaging
**部署时间**: 2025-12-25
**数据状态**: 2025年完整，2015-2024慢速回填中

---

## 1. PM2 服务管理

### 服务配置

| 配置项 | 值 |
|--------|-----|
| 服务名 | `dca-calculator` |
| 端口 | 3110 |
| 绑定地址 | 100.103.163.38 (Tailscale IP) |
| 工作目录 | `/home/kunkka/projects/dollar-cost-averaging` |
| 启动脚本 | `node .next/standalone/server.js` |
| 日志路径 | `~/.pm2/logs/dca-calculator-*.log` |

### 常用命令

```bash
# 查看所有服务
pm2 list

# 查看服务详情
pm2 info dca-calculator

# 查看实时日志
pm2 logs dca-calculator

# 查看最近 50 行日志（不跟踪）
pm2 logs dca-calculator --lines 50 --nostream

# 重启服务（应用新构建）
cd /home/kunkka/projects/dollar-cost-averaging
npm run build
pm2 restart dca-calculator --update-env

# 停止服务
pm2 stop dca-calculator

# 删除服务
pm2 delete dca-calculator

# 保存 PM2 配置
pm2 save

# 实时监控（CPU/内存）
pm2 monit
```

### 重新部署流程

```bash
# 1. 进入项目目录
cd /home/kunkka/projects/dollar-cost-averaging

# 2. 拉取最新代码（如有 Git）
git pull

# 3. 安装依赖（如有更新）
npm install

# 4. 构建生产版本
npm run build

# 5. 重启服务
pm2 restart dca-calculator --update-env

# 6. 验证服务
pm2 logs dca-calculator --lines 20 --nostream
curl "http://100.103.163.38:3110/dollar-cost-averaging/api/assets"
```

---

## 2. Caddy 反向代理

### 配置说明

**配置文件**: `~/.config/caddy/Caddyfile`

**关键配置块**:
```caddy
:3200 {
    # Dollar Cost Averaging Calculator
    handle /dollar-cost-averaging* {
        reverse_proxy 100.103.163.38:3110
    }

    # ... 其他服务配置
}
```

**访问链路**:
```
用户浏览器
  ↓ HTTPS
Cloudflare (kunkka.spailab.com)
  ↓
Caddy (100.103.163.38:3200)
  ↓ 反向代理
Next.js (100.103.163.38:3110)
```

### 配置生效

**注意**: Caddy 配置修改后需要管理员权限重载

```bash
# 查看 Caddy 进程
ps aux | grep caddy | grep kunkka

# 重载配置（需要管理员权限）
sudo caddy-reload
# 或
sudo systemctl reload caddy-kunkka

# 查看 Caddy 日志
tail -f ~/.local/share/caddy/access.log | grep dollar-cost
```

### 验证反向代理

```bash
# 1. 测试后端直连
curl -s "http://100.103.163.38:3110/dollar-cost-averaging/api/assets" | python3 -m json.tool

# 2. 测试 Caddy 代理（本地）
curl -s "http://100.103.163.38:3200/dollar-cost-averaging/api/assets" | python3 -m json.tool

# 3. 测试公网访问
curl -s "https://kunkka.spailab.com/dollar-cost-averaging/api/assets" | python3 -m json.tool
```

---

## 3. 数据维护策略

### 数据源与质量

- **数据源**: Yahoo Finance
- **价格类型**: Adjusted Close（复权价格）
- **更新频率**: 每日 UTC 2:30
- **历史回填**: 每小时 1 个窗口（60 天）

### 当前数据状态

| Ticker | 记录数 | 开始日期 | 结束日期 | 状态 |
|--------|--------|----------|----------|------|
| BTC-USD | 359 | 2025-01-01 | 2025-12-25 | ✅ 2025完整 |
| ETH-USD | 359 | 2025-01-01 | 2025-12-25 | ✅ 2025完整 |
| SPY | 246+ | 2015-01-02 | 2025-12-24 | ⚠️ 部分历史 |
| QQQ | 246+ | 部分 | 2025-12-24 | ⚠️ 部分历史 |
| GLD | 246+ | 部分 | 2025-12-24 | ⚠️ 部分历史 |
| BND | 246+ | 部分 | 2025-12-24 | ⚠️ 部分历史 |

### 数据维护任务

#### A. 每日更新（Daily Update）

**目的**: 拉取最近 10 天数据，确保当天数据可用

**Cron 配置**:
```cron
# 编辑 crontab
crontab -e

# 添加以下行（每天 UTC 2:30，美股收盘后）
30 2 * * * cd /home/kunkka/projects/dollar-cost-averaging && npm run daily-update >> /tmp/dca-daily.log 2>&1
```

**手动运行**:
```bash
cd /home/kunkka/projects/dollar-cost-averaging
npm run daily-update
```

**查看日志**:
```bash
tail -f /tmp/dca-daily.log
```

**成功判据**:
- 所有 6 个 ticker 返回 `✓ Succeeded`
- 每个 ticker 的 `MAX(date)` 在最近 1-2 个交易日内
- `ingest_state.last_daily_update` 字段更新为当天

#### B. 历史回填（Backfill）

**目的**: 慢速填充 2015-2024 年历史数据

**Cron 配置**:
```cron
# 每小时第 5 分钟运行一次
5 * * * * cd /home/kunkka/projects/dollar-cost-averaging && npm run backfill >> /tmp/dca-backfill.log 2>&1
```

**手动运行**:
```bash
cd /home/kunkka/projects/dollar-cost-averaging

# 单次回填（每个 ticker 1 个窗口）
npm run backfill

# 受控循环回填（每个 ticker N 个窗口）
npm run backfill-loop 5
```

**查看进度**:
```bash
# 查看覆盖报告
npm run check-db

# 查看游标位置
node -e "const db = require('better-sqlite3')('./data/prices.sqlite'); console.table(db.prepare('SELECT ticker, backfill_cursor, status, COUNT(*) as records FROM ingest_state LEFT JOIN price_daily USING(ticker) GROUP BY ticker').all()); db.close();"
```

**完成判据**:
- 所有 ticker 的 `backfill_cursor` 为 `null`
- 所有 ticker 的 `status` 为 `'ok'`
- 每个 ticker 的记录数达到预期：
  - ETF (SPY/QQQ/GLD/BND): ~2500+ 条
  - BTC-USD: ~3600+ 条（24/7 交易）
  - ETH-USD: ~2400+ 条（2015年8月上线）

#### C. 数据检查

```bash
# 快速检查覆盖情况
npm run check-db

# 详细查询示例
node -e "
const db = require('better-sqlite3')('./data/prices.sqlite');
const stats = db.prepare(\`
  SELECT
    ticker,
    COUNT(*) as total_records,
    MIN(date) as start_date,
    MAX(date) as end_date,
    (SELECT COUNT(*) FROM price_daily WHERE ticker = a.ticker AND date >= '2025-01-01') as records_2025
  FROM price_daily p
  JOIN assets a ON p.ticker = a.ticker
  GROUP BY ticker
\`).all();
console.table(stats);
db.close();
"
```

### SQLite 数据库备份

**推荐策略**: 每天备份，保留 7 天

**Cron 配置**:
```cron
# 每天 UTC 3:00 备份（日更完成后）
0 3 * * * cp /home/kunkka/projects/dollar-cost-averaging/data/prices.sqlite /home/kunkka/backups/dca-prices-$(date +\%Y\%m\%d).sqlite && find /home/kunkka/backups/dca-prices-*.sqlite -mtime +7 -delete
```

**手动备份**:
```bash
# 创建备份目录
mkdir -p /home/kunkka/backups

# 立即备份
cp /home/kunkka/projects/dollar-cost-averaging/data/prices.sqlite \
   /home/kunkka/backups/dca-prices-$(date +%Y%m%d).sqlite

# 清理 7 天前的备份
find /home/kunkka/backups/dca-prices-*.sqlite -mtime +7 -delete
```

**恢复备份**:
```bash
# 停止服务
pm2 stop dca-calculator

# 恢复数据库
cp /home/kunkka/backups/dca-prices-YYYYMMDD.sqlite \
   /home/kunkka/projects/dollar-cost-averaging/data/prices.sqlite

# 重启服务
pm2 start dca-calculator
```

### 数据库修复

如果数据库出现损坏（SQLITE_CORRUPT）：

```bash
cd /home/kunkka/projects/dollar-cost-averaging

# 运行修复脚本（会尝试从备份恢复）
npx tsx scripts/repair-db.ts

# 如无法恢复，重新摄取当年数据
npm run ingest-2025

# 检查修复结果
npm run check-db
```

---

## 4. 监控与告警

### 服务健康检查

```bash
# PM2 服务状态
pm2 list | grep dca-calculator

# 检查端口监听
netstat -tuln | grep 3110
# 或
lsof -i :3110

# 测试 API 响应
curl -f "http://100.103.163.38:3110/dollar-cost-averaging/api/assets" || echo "API 不可用"
```

### 日志监控关键字

**错误关键字**:
```bash
# 查找错误日志
pm2 logs dca-calculator --err --lines 100 --nostream | grep -E "(Error|ECONNREFUSED|SQLITE_CORRUPT|429|500)"

# 数据回填错误
tail -100 /tmp/dca-backfill.log | grep "✗"

# 日更错误
tail -100 /tmp/dca-daily.log | grep -E "(Failed|Error|✗)"
```

### 性能指标

```bash
# PM2 监控
pm2 monit

# 内存使用
pm2 info dca-calculator | grep memory

# CPU 使用
pm2 info dca-calculator | grep cpu

# 进程重启次数
pm2 list | grep dca-calculator
# 查看 "restart" 列，正常应该很少重启
```

### Apprise 通知（可选）

如果配置了 Apprise，可以在任务失败时发送通知：

```bash
# 日更失败通知
30 2 * * * cd /home/kunkka/projects/dollar-cost-averaging && npm run daily-update >> /tmp/dca-daily.log 2>&1 && apprise -t "DCA Daily Update" -b "✓ Success" lark://... || apprise -t "DCA Daily Update FAILED" -b "✗ Check /tmp/dca-daily.log" lark://...
```

---

## 5. 故障排查

### 问题：前端页面 404

**可能原因**:
- Caddy 配置未生效
- PM2 服务未运行
- basePath 配置错误

**排查步骤**:
```bash
# 1. 检查 PM2 服务
pm2 list | grep dca-calculator

# 2. 测试后端直连
curl "http://100.103.163.38:3110/dollar-cost-averaging/api/assets"

# 3. 检查 Caddy 配置
cat ~/.config/caddy/Caddyfile | grep -A 3 dollar-cost

# 4. 查看 Caddy 日志
tail -50 ~/.local/share/caddy/access.log | grep dollar-cost
```

### 问题：API 返回空数据

**可能原因**:
- 数据库为空或损坏
- 查询日期区间无数据

**排查步骤**:
```bash
# 1. 检查数据库文件
ls -lh /home/kunkka/projects/dollar-cost-averaging/data/prices.sqlite

# 2. 检查数据覆盖
npm run check-db

# 3. 查看 PM2 日志
pm2 logs dca-calculator --lines 50 --nostream | grep -E "(Error|SQLITE)"

# 4. 测试特定查询
curl "http://100.103.163.38:3110/dollar-cost-averaging/api/prices?ticker=BTC-USD&start=2025-01-01&end=2025-12-25"
```

### 问题：数据库损坏

**解决方案**:
```bash
# 1. 停止服务
pm2 stop dca-calculator

# 2. 尝试修复
cd /home/kunkka/projects/dollar-cost-averaging
npx tsx scripts/repair-db.ts

# 3. 如果修复失败，删除并重建
rm data/prices.sqlite
npm run ingest-2025

# 4. 重启服务
pm2 start dca-calculator

# 5. 验证
npm run check-db
```

### 问题：Yahoo Finance 限流（429）

**解决方案**:
- 减少回填频率（cron 从每小时改为每 2 小时）
- 增加请求间隔（修改 `SLEEP_MS`）
- 等待一段时间后重试

---

## 6. 维护日历

| 任务 | 频率 | 时间 | 说明 |
|------|------|------|------|
| 每日更新 | 每天 | UTC 2:30 | 拉取最近交易日数据 |
| 历史回填 | 每小时 | 每小时第5分钟 | 慢速填充历史数据 |
| 数据库备份 | 每天 | UTC 3:00 | 备份并保留 7 天 |
| 服务监控 | 持续 | - | PM2 自动监控 |
| 日志清理 | 每周 | 手动 | 清理旧日志文件 |

---

## 联系信息

**项目维护**: SIGNALPLUS Team
**部署环境**: kunkka@spailab
**最后更新**: 2025-12-25
