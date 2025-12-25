import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Dollar-Cost Averaging Calculator',
  description: '定投计算器 - 模拟定期投资策略的回测工具',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}
