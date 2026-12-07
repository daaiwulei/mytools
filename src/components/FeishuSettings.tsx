import { useState } from 'react'
import { ArrowLeft, CheckCircle2, Cloud, Database, ExternalLink, KeyRound } from 'lucide-react'
import { trpc } from '@/providers/trpc'

type SettingsData = {
  appId: string
  appToken: string
  tableId: string
  hasSecret: boolean
  configured: boolean
}

function SettingsForm({ initial, onDone }: { initial: SettingsData; onDone: () => void }) {
  const [appId, setAppId] = useState(initial.appId)
  const [appSecret, setAppSecret] = useState('')
  const [appToken, setAppToken] = useState(initial.appToken)
  const [error, setError] = useState('')
  const save = trpc.settings.save.useMutation()

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await save.mutateAsync({ appId, appSecret, appToken })
      onDone()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '连接失败，请检查后重试')
    }
  }

  return (
    <form className="settings-form" onSubmit={submit}>
      <div className="settings-field">
        <label htmlFor="feishu-app-id">1. 飞书应用 App ID</label>
        <input id="feishu-app-id" value={appId} onChange={(event) => setAppId(event.target.value)} required placeholder="cli_…" autoComplete="off" />
      </div>
      <div className="settings-field">
        <label htmlFor="feishu-app-secret">2. 飞书应用 App Secret</label>
        <input id="feishu-app-secret" type="password" value={appSecret} onChange={(event) => setAppSecret(event.target.value)} required={!initial.hasSecret} placeholder={initial.hasSecret ? '已保存；不修改可留空' : '只在你的服务器中使用'} autoComplete="off" />
        <small>不会写入网页源码，也不会显示在浏览器里。</small>
      </div>
      <div className="settings-field">
        <label htmlFor="feishu-app-token">3. 多维表格 App Token</label>
        <input id="feishu-app-token" value={appToken} onChange={(event) => setAppToken(event.target.value)} required placeholder="多维表格链接中 /base/ 后面的部分" autoComplete="off" />
        <small>请使用一个空白多维表格；程序会在其中新建「日常拾光」数据表。</small>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button settings-submit" type="submit" disabled={save.isPending}>
        <Cloud size={18} />{save.isPending ? '正在连接并检查权限…' : initial.configured ? '保存并测试连接' : '连接飞书并自动建表'}
      </button>
      {initial.tableId && <p className="table-id">当前数据表 ID：{initial.tableId}</p>}
    </form>
  )
}

export default function FeishuSettings({ onDone, onBack }: {
  onDone: () => void
  onBack?: () => void
}) {
  const query = trpc.settings.get.useQuery()

  return (
    <main className="settings-page">
      {onBack && (
        <div className="settings-topbar">
          <button className="icon-button" type="button" onClick={onBack} aria-label="返回待办"><ArrowLeft size={21} /></button>
        </div>
      )}
      <section className="settings-heading">
        <p className="section-kicker">FEISHU CONNECTION</p>
        <h1>把记录安放在飞书</h1>
        <p>飞书多维表格保存正式数据，浏览器只保留离线缓存和待同步修改。</p>
      </section>

      <section className="setup-steps" aria-label="飞书准备步骤">
        <article>
          <KeyRound size={20} />
          <div><strong>创建企业自建应用</strong><p>在飞书开放平台创建应用，添加多维表格读写权限，并发布版本。</p><a href="https://open.feishu.cn/app" target="_blank" rel="noreferrer">打开开发者后台<ExternalLink size={12} /></a></div>
        </article>
        <article>
          <Database size={20} />
          <div><strong>新建一个空白多维表格</strong><p>在表格右上角「…」→「更多」→「添加文档应用」中搜索应用，并给它可编辑权限。</p><a href="https://www.feishu.cn/base" target="_blank" rel="noreferrer">打开飞书多维表格<ExternalLink size={12} /></a></div>
        </article>
        <article>
          <CheckCircle2 size={20} />
          <div><strong>在下方完成连接</strong><p>字段会按「标题、日期、分类、完成状态、下一步」等自动创建，无需手工建列。</p></div>
        </article>
      </section>

      <section className="settings-card">
        {query.isLoading && <p className="settings-loading">正在读取连接状态…</p>}
        {query.error && <p className="form-error">无法读取设置：{query.error.message}</p>}
        {query.data && <SettingsForm key={`${query.data.appId}:${query.data.tableId}`} initial={query.data} onDone={onDone} />}
      </section>
      <p className="settings-privacy">安全提示：不要把 App Secret 发到聊天、截图或公开代码仓库。如果曾泄露，请先在飞书后台重置。</p>
    </main>
  )
}
