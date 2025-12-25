# 运维手册 (OPS)

Dollar-Cost Averaging Calculator 运维操作指南

## 1. PM2 服务管理

### 启动服务

```bash
cd /home/kunkka/projects/dollar-cost-averaging
pm2 start ecosystem.config.js
pm2 save
```

### 重启服务（应用新构建）

```bash
cd /home/kunkka/projects/dollar-cost-averaging
npm run build
pm2 restart ecosystem.config.js --update-env
pm2 save
```

### 查看服务状态

```bash
pm2 list | grep dca-calculator
pm2 info dca-calculator
pm2 logs dca-calculator --lines 50
```

### 停止/删除服务

```bash
pm2 stop dca-calculator
pm2 delete dca-calculator
```

## 2. Caddy 反向代理配置

**配置文件**: `~/.config/caddy/Caddyfile`

**配置块**（已配置，无需修改）:

```caddy
http://100.103.163.38:3200 {
    # Dollar Cost Averaging Calculator
    handle /dollar-cost-averaging* {
        reverse_proxy 100.103.163.38:3110
    }

    # ... 其他服务配置
}
```

**重载配置**（需要管理员权限）:

```bash
sudo systemctl reload caddy-kunkka
# 或
sudo caddy-reload
```

**验证反向代理**:

```bash
# 测试后端直连
curl -I "http://100.103.163.38:3110/dollar-cost-averaging"

# 测试 Caddy 代理
curl -I "http://100.103.163.38:3200/dollar-cost-averaging"

# 测试公网访问
curl -I "https://kunkka.spailab.com/dollar-cost-averaging"
```

## 3. 定时任务 (Cron)

### Cron 配置示例

编辑用户 crontab:

```bash
crontab -e
```

添加以下任务:

```cron
# 每日更新 - 每天 UTC 02:30 (美股收盘后)
30 2 * * * cd /home/kunkka/projects/dollar-cost-averaging && npm run cron:daily >> /tmp/dca-daily.log 2>&1

# 历史回填 - 每小时第 5 分钟运行（慢速填充）
5 * * * * cd /home/kunkka/projects/dollar-cost-averaging && npm run cron:backfill >> /tmp/dca-backfill.log 2>&1

# 数据库备份 - 每天 UTC 03:00（日更完成后）
0 3 * * * cp /home/kunkka/projects/dollar-cost-averaging/data/prices.sqlite /home/kunkka/backups/dca-prices-$(date +\%Y\%m\%d).sqlite && find /home/kunkka/backups/dca-prices-*.sqlite -mtime +7 -delete
```

**注意事项**:
- 全程串行执行，避免并发写入 SQLite
- 使用幂等 UPSERT，避免重复数据
- 慢速回填每次只处理少量窗口，防止数据库损坏
- 日志输出到 /tmp 便于排查

### 查看定时任务日志

```bash
# 日更日志
tail -f /tmp/dca-daily.log

# 回填日志
tail -f /tmp/dca-backfill.log

# 最近 50 行
tail -50 /tmp/dca-daily.log
```

## 4. 数据维护

### 手动数据更新

```bash
cd /home/kunkka/projects/dollar-cost-averaging

# 检查数据覆盖情况
npm run check-db

# 或查看详细摘要
npm run db:summary

# 手动日更（拉取最近 10 天）
npm run daily-update

# 手动回填（单次，每个 ticker 1 个窗口）
npm run backfill

# 受控循环回填（每个 ticker N 个窗口）
npm run backfill-loop 5
```

### 数据库备份与恢复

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

如果数据库出现损坏 (SQLITE_CORRUPT):

```bash
cd /home/kunkka/projects/dollar-cost-averaging

# 运行修复脚本（会尝试从备份恢复）
npx tsx scripts/repair-db.ts

# 如无法恢复，重新摄取当年数据
rm data/prices.sqlite
npm run ingest-2025

# 检查修复结果
npm run check-db
```

## 5. 快速排障

### 问题：前端页面 404

```bash
# 1. 检查 PM2 服务
pm2 list | grep dca-calculator

# 2. 测试后端直连
curl -I "http://100.103.163.38:3110/dollar-cost-averaging"

# 3. 检查 Caddy 配置
cat ~/.config/caddy/Caddyfile | grep -A 3 dollar-cost

# 4. 查看 PM2 日志
pm2 logs dca-calculator --lines 50 --nostream
```

### 问题：API 返回空数据

```bash
# 1. 检查数据库文件
ls -lh /home/kunkka/projects/dollar-cost-averaging/data/prices.sqlite

# 2. 检查数据覆盖
npm run db:summary

# 3. 查看 PM2 日志
pm2 logs dca-calculator --lines 50 --nostream | grep -E "(Error|SQLITE)"

# 4. 测试特定查询
curl -s "http://100.103.163.38:3110/dollar-cost-averaging/api/prices?ticker=BTC-USD&start=2025-01-01&end=2025-12-25" | head -20
```

### 问题：Yahoo Finance 限流 (429)

**解决方案**:
- 减少回填频率（cron 从每小时改为每 2 小时）
- 增加请求间隔（修改脚本中的 SLEEP_MS）
- 等待一段时间后重试

### 问题：服务内存占用过高

```bash
# 查看内存使用
pm2 info dca-calculator | grep memory

# 如超过限制，重启服务
pm2 restart dca-calculator
```

## 6. 监控指标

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

## 7. 维护日历

| 任务 | 频率 | 时间 | 说明 |
|------|------|------|------|
| 每日更新 | 每天 | UTC 2:30 | 拉取最近交易日数据 |
| 历史回填 | 每小时 | 每小时第5分钟 | 慢速填充历史数据 |
| 数据库备份 | 每天 | UTC 3:00 | 备份并保留 7 天 |
| 服务监控 | 持续 | - | PM2 自动监控 |
| 日志清理 | 每周 | 手动 | 清理旧日志文件 |

## 8. 联系信息

**项目维护**: SIGNALPLUS Team
**部署环境**: kunkka@spailab
**公网访问**: https://kunkka.spailab.com/dollar-cost-averaging
**最后更新**: 2025-12-25
