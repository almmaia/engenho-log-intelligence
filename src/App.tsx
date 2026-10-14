import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import Papa from 'papaparse'
import readXlsxFile from 'read-excel-file/browser'
import {
  Activity, AlertCircle, AlertTriangle, ArrowRight,
  ArrowUpRight, BarChart3, Bell, Boxes, Check, CheckCircle2, ChevronDown,
  ChevronRight, CircleHelp, ClipboardList, Clock3, Download, FileSpreadsheet,
  FileUp, Filter, LayoutDashboard, MessageSquareText, PackageSearch,
  Search, Send, Settings2, ShieldCheck, Sparkles, Upload, X,
} from 'lucide-react'

const ActivityChart = lazy(() => import('./ActivityChart'))

type StockRow = {
  sku: string
  description: string
  warehouse: string
  quantity: number
  unitValue: number | null
  date: string
  movement: string
  document: string
  status: string
  sourceLine: number
}
type Finding = {
  id: string
  sku: string
  description: string
  warehouse: string
  type: string
  reason: string
  risk: 'Alto' | 'Médio' | 'Baixo'
  status: string
  quantity: number
  unitValue: number | null
  sourceLine: number
  date: string
  document: string
  demo?: boolean
  comments?: string[]
  history?: string[]
}
type ImportRecord = { id: string; file: string; date: string; rows: number; findings: number; demo?: boolean }
type Page = 'dashboard' | 'imports' | 'occurrences' | 'assistant' | 'reports'
type FieldKey = 'sku' | 'description' | 'warehouse' | 'quantity' | 'unitValue' | 'date' | 'movement' | 'document' | 'status'

const sampleFindings: Finding[] = [
  { id: 'OC-2401', sku: 'MT-0842', description: 'Rolamento SKF 6205 2RS', warehouse: 'ALM-01', type: 'Saldo negativo', reason: 'Saldo atual de -12 unidades encontrado no relatório importado.', risk: 'Alto', status: 'Nova', quantity: -12, unitValue: 86.5, sourceLine: 18, date: '12/06/2025', document: 'REQ-8730', demo: true },
  { id: 'OC-2402', sku: 'EL-0218', description: 'Cabo flexível 2,5 mm² — azul', warehouse: 'ALM-03', type: 'Cadastro sem movimentação', reason: 'Material consta no arquivo sem data de movimentação informada.', risk: 'Médio', status: 'Em análise', quantity: 340, unitValue: 4.9, sourceLine: 42, date: '—', document: '—', demo: true },
  { id: 'OC-2403', sku: 'MT-0842', description: 'Rolamento SKF 6205 2RS', warehouse: 'ALM-01', type: 'Registro duplicado', reason: 'SKU e almoxarifado aparecem em mais de uma linha do arquivo.', risk: 'Médio', status: 'Aguardando conferência física', quantity: 18, unitValue: 86.5, sourceLine: 19, date: '12/06/2025', document: 'REQ-8731', demo: true },
  { id: 'OC-2404', sku: 'EM-0105', description: 'Disjuntor tripolar 32A', warehouse: 'ALM-02', type: 'Valor unitário ausente', reason: 'O campo de valor unitário está vazio; impacto financeiro não calculado.', risk: 'Baixo', status: 'Nova', quantity: 24, unitValue: null, sourceLine: 77, date: '11/06/2025', document: 'NF-20310', demo: true },
]

const demoImports: ImportRecord[] = [
  { id: 'IMP-0089', file: 'posicao_estoque_junho.xlsx', date: '14/06/2025 · 09:32', rows: 1284, findings: 18, demo: true },
  { id: 'IMP-0088', file: 'movimentacoes_almoxarifado.csv', date: '12/06/2025 · 16:08', rows: 346, findings: 7, demo: true },
  { id: 'IMP-0087', file: 'inventario_fisico_2025.xlsx', date: '10/06/2025 · 11:46', rows: 892, findings: 12, demo: true },
]

const fieldLabels: Record<FieldKey, string> = {
  sku: 'Código SKU', description: 'Descrição', warehouse: 'Almoxarifado', quantity: 'Quantidade',
  unitValue: 'Valor unitário', date: 'Data da movimentação', movement: 'Tipo de movimentação',
  document: 'Documento de origem', status: 'Status do registro',
}

const aliases: Record<FieldKey, string[]> = {
  sku: ['sku', 'codigo', 'codigomaterial', 'codigoproduto', 'material', 'item', 'produto', 'cod'],
  description: ['descricao', 'descricaomaterial', 'nomematerial', 'produto', 'materialdescricao'],
  warehouse: ['almoxarifado', 'deposito', 'armazem', 'local', 'codalmoxarifado', 'warehouse'],
  quantity: ['quantidade', 'saldo', 'estoque', 'saldoatual', 'qtd', 'quant', 'quantity'],
  unitValue: ['valorunitario', 'precounitario', 'custo', 'valor', 'unitvalue'],
  date: ['datamovimentacao', 'data', 'datamovimento', 'dtmov', 'datainventario'],
  movement: ['tipomovimentacao', 'movimento', 'tipo', 'operacao'],
  document: ['documento', 'documentoorigem', 'nota', 'nf', 'referencia', 'origem'],
  status: ['status', 'situacao', 'estado', 'statusregistro'],
}

const chartData = [
  { day: 'Seg', findings: 12, analyzed: 145 },
  { day: 'Ter', findings: 18, analyzed: 212 },
  { day: 'Qua', findings: 14, analyzed: 186 },
  { day: 'Qui', findings: 25, analyzed: 248 },
  { day: 'Sex', findings: 19, analyzed: 219 },
  { day: 'Sáb', findings: 8, analyzed: 96 },
  { day: 'Dom', findings: 11, analyzed: 132 },
]

const money = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const dateLabel = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date())

function readStorage<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) as T : fallback
  } catch {
    return fallback
  }
}

export default function App() {
  const [page, setPage] = useState<Page>('dashboard')
  const [findings, setFindings] = useState<Finding[]>(() => readStorage('eli-findings', sampleFindings))
  const [imports, setImports] = useState<ImportRecord[]>(() => readStorage('eli-imports', demoImports))
  const [records, setRecords] = useState<StockRow[]>(() => readStorage('eli-records', []))
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Finding | null>(null)
  const [notice, setNotice] = useState('')
  const showNotice = (text: string) => { setNotice(text); window.setTimeout(() => setNotice(''), 3500) }
  const persistFindings = (value: Finding[]) => { setFindings(value); localStorage.setItem('eli-findings', JSON.stringify(value)) }
  const persistImports = (value: ImportRecord[]) => { setImports(value); localStorage.setItem('eli-imports', JSON.stringify(value)) }
  const persistRows = (value: StockRow[]) => { setRecords(value); localStorage.setItem('eli-records', JSON.stringify(value)) }
  const nav = (target: Page) => { setPage(target); setSelected(null) }
  const occurrenceQuery = normalize(query)
  const visibleFindings = findings.filter(item => !occurrenceQuery || normalize(`${item.sku} ${item.description} ${item.warehouse} ${item.type} ${item.status}`).includes(occurrenceQuery))
  const openCount = findings.filter(item => !['Resolvida', 'Descartada'].includes(item.status)).length
  const estimatedImpact = findings.reduce((sum, item) => sum + (item.unitValue != null && item.quantity < 0 ? Math.abs(item.quantity * item.unitValue) : 0), 0)

  const updateFinding = (id: string, values: Partial<Finding>) => {
    const updated = findings.map(item => item.id === id ? {
      ...item,
      ...values,
      history: values.status && values.status !== item.status
        ? [...(item.history ?? []), `Status alterado de “${item.status}” para “${values.status}” em ${new Date().toLocaleString('pt-BR')}.`]
        : values.history ?? item.history,
    } : item)
    persistFindings(updated)
    setSelected(updated.find(item => item.id === id) ?? null)
  }

  const downloadCsv = (rows: Finding[], filename: string) => {
    const headers = ['ID', 'SKU', 'Descrição', 'Almoxarifado', 'Tipo', 'Risco', 'Status', 'Quantidade', 'Valor unitário', 'Linha de origem', 'Documento', 'Motivo']
    const escape = (v: string | number | null) => {
      let text = String(v ?? '')
      if (typeof v === 'string' && /^[\t\r ]*[=+\-@]/.test(v)) text = `'${text}`
      return `"${text.replace(/"/g, '""')}"`
    }
    const body = rows.map(r => [r.id, r.sku, r.description, r.warehouse, r.type, r.risk, r.status, r.quantity, r.unitValue, r.sourceLine, r.document, r.reason].map(escape).join(';'))
    const blob = new Blob(['\uFEFF' + [headers.map(escape).join(';'), ...body].join('\n')], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = filename
    link.click()
    URL.revokeObjectURL(link.href)
    showNotice('Relatório CSV exportado.')
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={e => { e.preventDefault(); nav('dashboard') }}>
          <span className="brand-mark"><Activity size={21} strokeWidth={2.6} /></span>
          <span><strong>engenho</strong><small>LOG INTELLIGENCE</small></span>
        </a>
        <div className="workspace-switch"><span className="workspace-icon">E</span><span><b>Engenho Soft</b><small>Ambiente de demonstração</small></span><ChevronDown size={15} /></div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Navegação principal">
          <NavItem icon={<LayoutDashboard size={18} />} label="Visão geral" active={page === 'dashboard'} onClick={() => nav('dashboard')} />
          <NavItem icon={<FileSpreadsheet size={18} />} label="Importações" active={page === 'imports'} onClick={() => nav('imports')} badge={imports.length} />
          <NavItem icon={<AlertCircle size={18} />} label="Ocorrências" active={page === 'occurrences'} onClick={() => nav('occurrences')} badge={openCount} />
          <NavItem icon={<Sparkles size={18} />} label="Assistente IA" active={page === 'assistant'} onClick={() => nav('assistant')} />
          <NavItem icon={<BarChart3 size={18} />} label="Relatórios" active={page === 'reports'} onClick={() => nav('reports')} />
        </nav>
        <div className="nav-label tools-label">GESTÃO</div>
        <div className="nav-disabled" title="Disponível numa próxima etapa"><Settings2 size={18} /> Configurações <span>EM BREVE</span></div>
        <div className="sidebar-bottom">
          <div className="plan-card"><span className="plan-icon"><ShieldCheck size={16} /></span><div><b>Dados protegidos</b><small>Arquivos processados localmente</small></div></div>
          <div className="user-profile"><span className="avatar">AM</span><div><b>Alan Maia</b><small>Administrador</small></div><ChevronDown size={16} /></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Engenho Soft</span><ChevronRight size={14} /><strong>{pageTitle(page)}</strong></div>
          <div className="top-actions"><span className="demo-pill"><span /> AMBIENTE DEMONSTRATIVO</span><button className="icon-button" aria-label="Notificações" onClick={() => showNotice(`${openCount} ocorrências aguardam análise.`)}><Bell size={18} /><i /></button><span className="top-avatar">AM</span></div>
        </header>
        <div className="page-content">
          {page === 'dashboard' && <Dashboard findings={findings} imports={imports} records={records} openCount={openCount} estimatedImpact={estimatedImpact} onNavigate={nav} onSelect={setSelected} onExport={() => downloadCsv(findings, 'ocorrencias-log-intelligence.csv')} />}
          {page === 'imports' && <Imports records={records} findings={findings} imports={imports} onImport={(rows, file, issues) => {
            const updatedRows = [...records, ...rows]
            persistRows(updatedRows)
            persistFindings([...issues, ...findings.filter(item => !item.demo)])
            persistImports([{ id: `IMP-${Date.now().toString().slice(-5)}`, file, date: `${dateLabel} · ${new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date())}`, rows: rows.length, findings: issues.length }, ...imports.filter(item => !item.demo)])
            showNotice(`Importação confirmada: ${rows.length} registros analisados, ${issues.length} ocorrência(s).`)
          }} onNotice={showNotice} />}
          {page === 'occurrences' && <Occurrences findings={visibleFindings} query={query} setQuery={setQuery} onSelect={setSelected} />}
          {page === 'assistant' && <Assistant findings={findings} records={records} onNavigate={nav} />}
          {page === 'reports' && <Reports findings={findings} imports={imports} records={records} onExport={() => downloadCsv(findings, 'relatorio-auditoria-logistica.csv')} />}
        </div>
        <footer className="footer"><span>Engenho Log Intelligence <span className="footer-version">MVP · v0.1</span></span><span><ShieldCheck size={13} /> Análise somente leitura · Nenhuma alteração é feita no ERP</span></footer>
      </main>
      {selected && <FindingDrawer finding={selected} onClose={() => setSelected(null)} onUpdate={updateFinding} />}
      {notice && <div role="status" className="toast"><CheckCircle2 size={17} />{notice}<button onClick={() => setNotice('')} aria-label="Fechar"><X size={15} /></button></div>}
    </div>
  )
}

function pageTitle(page: Page) {
  return ({ dashboard: 'Visão geral', imports: 'Importações', occurrences: 'Central de ocorrências', assistant: 'Assistente IA', reports: 'Relatórios' })[page]
}

function NavItem({ icon, label, active, onClick, badge }: { icon: ReactNode; label: string; active: boolean; onClick: () => void; badge?: number }) {
  return <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}>{icon}<span>{label}</span>{badge != null && <b className="nav-badge">{badge}</b>}</button>
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action && <div className="heading-action">{action}</div>}</div>
}

function MetricCard({ icon, label, value, note, tone = 'blue', trend }: { icon: ReactNode; label: string; value: string; note: string; tone?: string; trend?: string }) {
  return <div className="metric-card"><div className="metric-top"><span className={`metric-icon ${tone}`}>{icon}</span>{trend && <span className="metric-trend"><ArrowUpRight size={13} />{trend}</span>}</div><div className="metric-value">{value}</div><div className="metric-label">{label}</div><div className="metric-note">{note}</div></div>
}

function Dashboard({ findings, imports, records, openCount, estimatedImpact, onNavigate, onSelect, onExport }: {
  findings: Finding[]; imports: ImportRecord[]; records: StockRow[]; openCount: number; estimatedImpact: number
  onNavigate: (page: Page) => void; onSelect: (finding: Finding) => void; onExport: () => void
}) {
  const riskCount = findings.filter(f => f.risk === 'Alto' && !['Resolvida', 'Descartada'].includes(f.status)).length
  return <>
    <PageHeading eyebrow={new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()).toUpperCase()} title="Bom dia, Alan" description="Aqui está um resumo da saúde do seu estoque nesta semana." action={<button className="button button-secondary" onClick={onExport}><Download size={16} /> Exportar relatório</button>} />
    <div className="data-notice"><span className="notice-dot" /><span><b>{records.length ? 'Dados importados neste navegador' : 'Visão demonstrativa'}</b> · {records.length ? 'Os indicadores usam seus arquivos e ocorrências importados.' : 'Os indicadores iniciais são exemplos ilustrativos; importe seus arquivos para analisar dados reais.'}</span><button onClick={() => onNavigate('imports')}>Importar dados <ArrowRight size={14} /></button></div>
    <section className="metric-grid">
      <MetricCard icon={<Boxes size={19} />} label="Registros analisados" value={records.length ? records.length.toLocaleString('pt-BR') : '2.522'} note={records.length ? 'Dados importados por você' : 'Dados de demonstração'} trend="+12,8%" />
      <MetricCard icon={<AlertTriangle size={19} />} label="Ocorrências em aberto" value={String(openCount).padStart(2, '0')} note="Precisam de investigação" tone="amber" />
      <MetricCard icon={<CircleHelp size={19} />} label="Risco alto" value={String(riskCount).padStart(2, '0')} note="Prioridade para conferência" tone="red" />
      <MetricCard icon={<BarChart3 size={19} />} label="Impacto identificado" value={estimatedImpact ? money(estimatedImpact) : 'R$ 1.038'} note={estimatedImpact ? 'Calculado nos saldos negativos' : 'Estimativa demonstrativa'} tone="green" />
    </section>
    <section className="dashboard-grid">
      <article className="panel chart-panel"><div className="panel-heading"><div><h2>Atividade de auditoria</h2><p>Volume analisado e ocorrências identificadas</p></div><button className="select-chip" onClick={() => onNavigate('reports')}>Últimos 7 dias <ChevronDown size={14} /></button></div>
        <div className="chart-legend"><span><i className="legend-blue" /> Registros analisados</span><span><i className="legend-amber" /> Ocorrências</span><span className="chart-stat">+18,4% <ArrowUpRight size={14} /></span></div>
        <div className="chart-wrap"><Suspense fallback={<div className="chart-loading">Carregando gráfico…</div>}><ActivityChart data={chartData} /></Suspense></div>
        <div className="chart-foot"><span>Dados ilustrativos do ambiente de demonstração</span><span><Clock3 size={13} /> Atualizado agora</span></div>
      </article>
      <article className="panel priority-panel"><div className="panel-heading"><div><h2>Prioridade de investigação</h2><p>Itens que merecem atenção primeiro</p></div><button className="text-link" onClick={() => onNavigate('occurrences')}>Ver todas <ArrowRight size={14} /></button></div>
        <div className="priority-summary"><span className="priority-total">{findings.filter(f => f.risk === 'Alto').length}</span><span>ocorrência(s) de alto risco<br /><small>com saldo negativo identificado</small></span><span className="priority-tag">ATENÇÃO</span></div>
        <div className="priority-list">{findings.slice(0, 3).map((item, i) => <button className="priority-item" key={item.id} onClick={() => onSelect(item)}><span className={`priority-rank ${i === 0 ? 'rank-hot' : ''}`}>{String(i + 1).padStart(2, '0')}</span><span className="priority-info"><b>{item.sku} · {item.type}</b><small>{item.warehouse} &nbsp;·&nbsp; {item.description}</small></span><span className={`risk-tag ${item.risk === 'Alto' ? 'risk-high' : item.risk === 'Médio' ? 'risk-medium' : 'risk-low'}`}>{item.risk}</span><ChevronRight size={15} className="priority-arrow" /></button>)}</div>
        <button className="full-link" onClick={() => onNavigate('occurrences')}>Abrir central de ocorrências <ArrowRight size={14} /></button>
      </article>
    </section>
    <section className="bottom-grid">
      <article className="panel"><div className="panel-heading"><div><h2>Últimas importações</h2><p>Arquivos processados recentemente</p></div><button className="text-link" onClick={() => onNavigate('imports')}>Histórico <ArrowRight size={14} /></button></div>
        <div className="mini-table"><div className="mini-row mini-header"><span>ARQUIVO</span><span>REGISTROS</span><span>OCORRÊNCIAS</span><span /></div>{imports.slice(0, 3).map(item => <div className="mini-row" key={item.id}><span className="file-cell"><span className="file-icon"><FileSpreadsheet size={16} /></span><span><b>{item.file}</b><small>{item.date}</small></span></span><span>{item.rows.toLocaleString('pt-BR')}</span><span><i className="count-dot">{item.findings}</i></span><ChevronRight size={14} className="muted-chevron" /></div>)}</div>
      </article>
      <article className="assist-card"><div className="assist-ornament"><span /><span /><span /></div><div className="assist-icon"><Sparkles size={18} /></div><div className="assist-badge"><span /> ASSISTENTE DISPONÍVEL</div><h2>Transforme dados em<br />decisões mais inteligentes.</h2><p>Converse com o assistente sobre as ocorrências e os registros importados.</p><button className="button button-white" onClick={() => onNavigate('assistant')}>Perguntar ao assistente <ArrowRight size={15} /></button><div className="assist-foot"><ShieldCheck size={13} /> Respostas baseadas nos dados disponíveis</div></article>
    </section>
  </>
}

function Imports({ records, findings, imports, onImport, onNotice }: {
  records: StockRow[]; findings: Finding[]; imports: ImportRecord[]; onImport: (rows: StockRow[], file: string, issues: Finding[]) => void; onNotice: (text: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<{ file: string; columns: string[]; rows: Record<string, unknown>[]; mapping: Record<FieldKey, string>; warnings: string[] } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [processing, setProcessing] = useState(false)
  const handleFile = async (file?: File) => {
    if (!file) return
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (!['csv', 'xlsx'].includes(ext ?? '')) { onNotice('Formato não suportado. Envie um arquivo CSV ou XLSX.'); return }
    if (file.size > 15 * 1024 * 1024) { onNotice('Arquivo acima de 15 MB. Divida o relatório e tente novamente.'); return }
    setProcessing(true)
    try {
      let raw: Record<string, unknown>[]
      if (ext === 'csv') {
        const text = await file.text()
        const result = Papa.parse<Record<string, unknown>>(text, { header: true, skipEmptyLines: 'greedy', dynamicTyping: false, transformHeader: h => h.trim() })
        if (result.errors.length && !result.data.length) throw new Error(result.errors[0].message)
        raw = result.data
      } else {
        const worksheets = await readXlsxFile(file)
        const sheetRows = worksheets[0]?.data as unknown[][] | undefined
        if (!sheetRows || sheetRows.length < 2) throw new Error('A primeira planilha precisa ter cabeçalho e ao menos uma linha de dados.')
        const columns = sheetRows[0].map(value => String(value ?? '').trim())
        raw = sheetRows.slice(1).map(values => Object.fromEntries(columns.map((column, index) => [column, values[index] ?? ''])))
      }
      if (!raw.length) throw new Error('O arquivo não contém linhas de dados.')
      if (raw.length > 50000) throw new Error('Limite de 50.000 linhas por arquivo excedido.')
      const columns = Object.keys(raw[0])
      const mapping = {} as Record<FieldKey, string>
      for (const [field, names] of Object.entries(aliases) as [FieldKey, string[]][]) {
        mapping[field] = columns.find(col => names.includes(normalize(col))) ?? ''
      }
      setDraft({ file: file.name, columns, rows: raw, mapping, warnings: [] })
    } catch (error) {
      onNotice(error instanceof Error ? `Não foi possível ler o arquivo: ${error.message}` : 'Não foi possível ler o arquivo.')
    } finally { setProcessing(false) }
  }
  const parseNumber = (value: unknown): number | null => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null
    let text = String(value ?? '').trim().replace(/[R$\s]/g, '')
    if (!text) return null
    if (text.includes(',') && text.includes('.')) text = text.lastIndexOf(',') > text.lastIndexOf('.') ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '')
    else if (text.includes(',')) text = text.replace(',', '.')
    const number = Number(text)
    return Number.isFinite(number) ? number : null
  }
  const prepared = useMemo(() => {
    if (!draft) return { rows: [] as StockRow[], issues: [] as Finding[], invalid: 0, duplicates: 0, missing: [] as FieldKey[] }
    const required: FieldKey[] = ['sku', 'quantity']
    const missing: FieldKey[] = required.filter((field: FieldKey) => !draft.mapping[field])
    const rows: StockRow[] = []
    const issues: Finding[] = []
    let invalid = 0
    let duplicates = 0
    const seen = new Set<string>()
    draft.rows.forEach((raw, index) => {
      const get = (field: FieldKey) => draft.mapping[field] ? raw[draft.mapping[field]] : ''
      const sku = String(get('sku') ?? '').trim()
      const warehouse = String(get('warehouse') ?? '').trim()
      const quantity = parseNumber(get('quantity'))
      const unitValue = parseNumber(get('unitValue'))
      const row: StockRow = { sku, description: String(get('description') ?? '').trim(), warehouse, quantity: quantity ?? 0, unitValue, date: String(get('date') ?? '').trim(), movement: String(get('movement') ?? '').trim(), document: String(get('document') ?? '').trim(), status: String(get('status') ?? '').trim(), sourceLine: index + 2 }
      if (!sku || quantity == null) {
        invalid++
        issues.push({ id: `OC-IMP-${Date.now()}-${index}`, sku: sku || 'Sem SKU', description: row.description || 'Registro incompleto', warehouse: warehouse || 'Não informado', type: !sku ? 'SKU ausente' : 'Quantidade inválida', reason: `Linha ${row.sourceLine}: ${!sku ? 'código SKU não informado.' : 'quantidade ausente ou em formato inválido.'}`, risk: 'Alto', status: 'Nova', quantity: row.quantity, unitValue, sourceLine: row.sourceLine, date: row.date || '—', document: row.document || '—' })
        return
      }
      rows.push(row)
      const key = `${normalize(sku)}|${normalize(warehouse)}`
      if (seen.has(key)) {
        duplicates++
        issues.push({ id: `OC-IMP-${Date.now()}-${index}`, sku, description: row.description, warehouse: warehouse || 'Não informado', type: 'Registro duplicado', reason: `Linha ${row.sourceLine}: este SKU e almoxarifado já aparecem no arquivo. Verifique se são posições separadas ou duplicidade.`, risk: 'Médio', status: 'Nova', quantity: row.quantity, unitValue, sourceLine: row.sourceLine, date: row.date || '—', document: row.document || '—' })
      }
      seen.add(key)
      if (quantity < 0) issues.push({ id: `OC-IMP-${Date.now()}-${index}-neg`, sku, description: row.description, warehouse: warehouse || 'Não informado', type: 'Saldo negativo', reason: `Linha ${row.sourceLine}: quantidade ${quantity} abaixo de zero no arquivo recebido. Confirme o saldo no ERP antes de qualquer ajuste.`, risk: 'Alto', status: 'Nova', quantity, unitValue, sourceLine: row.sourceLine, date: row.date || '—', document: row.document || '—' })
      if (!row.date) issues.push({ id: `OC-IMP-${Date.now()}-${index}-date`, sku, description: row.description, warehouse: warehouse || 'Não informado', type: 'Data ausente', reason: `Linha ${row.sourceLine}: não há data de movimentação para contextualizar o registro.`, risk: 'Baixo', status: 'Nova', quantity, unitValue, sourceLine: row.sourceLine, date: '—', document: row.document || '—' })
      if (unitValue != null && unitValue < 0) issues.push({ id: `OC-IMP-${Date.now()}-${index}-value`, sku, description: row.description, warehouse: warehouse || 'Não informado', type: 'Valor unitário negativo', reason: `Linha ${row.sourceLine}: valor unitário negativo (${money(unitValue)}). Verifique a coluna de origem e a convenção do ERP.`, risk: 'Médio', status: 'Nova', quantity, unitValue, sourceLine: row.sourceLine, date: row.date || '—', document: row.document || '—' })
    })
    return { rows, issues, invalid, duplicates, missing }
  }, [draft])

  return <>
    <PageHeading eyebrow="ENTRADA DE DADOS" title="Importações" description="Traga relatórios do seu ERP para validar e auditar — sem conectar ou alterar o sistema de origem." action={<span className="secure-chip"><ShieldCheck size={15} /> Processamento local</span>} />
    <div className="import-disclaimer"><AlertCircle size={16} /><span><b>Importação demonstrativa neste MVP.</b> Os arquivos ficam apenas neste navegador, não são enviados a um servidor. Limite: 15 MB e 50.000 linhas. Integrações diretas com ERP não estão conectadas.</span></div>
    {!draft ? <div className={`upload-zone ${dragging ? 'dragging' : ''}`} onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={e => { e.preventDefault(); setDragging(false); void handleFile(e.dataTransfer.files[0]) }}>
      <input ref={inputRef} type="file" accept=".csv,.xlsx" hidden onChange={(e: ChangeEvent<HTMLInputElement>) => void handleFile(e.target.files?.[0])} />
      <span className="upload-icon">{processing ? <Activity size={24} className="spin" /> : <Upload size={24} />}</span><h2>{processing ? 'Lendo arquivo…' : 'Importe um relatório de estoque'}</h2><p>Arraste um arquivo até aqui ou escolha no seu computador.</p><button className="button button-primary" disabled={processing} onClick={() => inputRef.current?.click()}><FileUp size={16} /> Selecionar arquivo</button><div className="file-formats"><span>CSV</span><span>XLSX</span><i>Até 15 MB</i></div>
      <div className="upload-privacy"><ShieldCheck size={14} /> Seus dados não saem deste navegador nesta demonstração</div>
    </div> : <div className="panel mapping-panel">
      <div className="mapping-head"><div className="uploaded-file"><span className="file-icon large"><FileSpreadsheet size={18} /></span><div><b>{draft.file}</b><small>{draft.rows.length.toLocaleString('pt-BR')} linhas · {draft.columns.length} colunas</small></div></div><button className="icon-button" onClick={() => setDraft(null)} aria-label="Cancelar importação"><X size={18} /></button></div>
      <div className="step-heading"><span className="step-number">1</span><div><h2>Mapeie as colunas</h2><p>Identificamos alguns campos automaticamente. Confirme os obrigatórios para continuar.</p></div></div>
      <div className="mapping-grid">{(Object.keys(fieldLabels) as FieldKey[]).map(key => <label className="mapping-field" key={key}><span>{fieldLabels[key]}{['sku', 'quantity'].includes(key) && <i>*</i>}</span><select value={draft.mapping[key]} onChange={e => setDraft({ ...draft, mapping: { ...draft.mapping, [key]: e.target.value } })}><option value="">— Não mapeado —</option>{draft.columns.map(column => <option key={column} value={column}>{column}</option>)}</select></label>)}</div>
      <div className="step-heading audit-step"><span className="step-number">2</span><div><h2>Prévia da auditoria</h2><p>Regras verificáveis. Nenhuma movimentação será feita no ERP.</p></div></div>
      {prepared.missing.length > 0 && <div className="error-banner"><AlertCircle size={16} />Mapeie os campos obrigatórios: {prepared.missing.map((x: FieldKey) => fieldLabels[x]).join(', ')}.</div>}
      <div className="audit-summary"><div className="audit-stat"><span className="audit-stat-icon neutral"><ClipboardList size={17} /></span><b>{draft.rows.length.toLocaleString('pt-BR')}</b><small>linhas lidas</small></div><div className="audit-stat"><span className="audit-stat-icon green"><Check size={17} /></span><b>{prepared.rows.length.toLocaleString('pt-BR')}</b><small>linhas válidas</small></div><div className="audit-stat"><span className="audit-stat-icon red"><AlertTriangle size={17} /></span><b>{prepared.invalid}</b><small>incompletas</small></div><div className="audit-stat"><span className="audit-stat-icon amber"><PackageSearch size={17} /></span><b>{prepared.duplicates}</b><small>possíveis duplicatas</small></div><div className="audit-stat"><span className="audit-stat-icon blue"><Activity size={17} /></span><b>{prepared.issues.length}</b><small>ocorrências</small></div></div>
      <div className="rule-note"><ShieldCheck size={15} /><span>Regras aplicadas: SKU e quantidade obrigatórios, saldo negativo, SKU/almoxarifado duplicados, valor unitário negativo e data ausente. Duplicidade sinalizada para revisão — não removida automaticamente.</span></div>
      {prepared.rows.length > 0 && <div className="preview-table-wrap"><table className="preview-table"><thead><tr><th>LINHA</th><th>SKU</th><th>DESCRIÇÃO</th><th>ALMOXARIFADO</th><th>QUANTIDADE</th><th>VALOR UNIT.</th><th>STATUS</th></tr></thead><tbody>{prepared.rows.slice(0, 8).map(row => <tr key={row.sourceLine}><td>{row.sourceLine}</td><td className="table-sku">{row.sku}</td><td>{row.description || '—'}</td><td>{row.warehouse || '—'}</td><td className={row.quantity < 0 ? 'negative' : ''}>{row.quantity}</td><td>{row.unitValue == null ? '—' : money(row.unitValue)}</td><td>{row.quantity < 0 ? <span className="risk-tag risk-high">Saldo negativo</span> : <span className="status-good"><Check size={12} /> Válido</span>}</td></tr>)}</tbody></table>{prepared.rows.length > 8 && <div className="table-more">Exibindo 8 de {prepared.rows.length.toLocaleString('pt-BR')} linhas válidas</div>}</div>}
      <div className="confirm-row"><button className="button button-ghost" onClick={() => setDraft(null)}>Cancelar</button><button className="button button-primary" disabled={prepared.missing.length > 0 || prepared.rows.length === 0} onClick={() => { onImport(prepared.rows, draft.file, prepared.issues); setDraft(null) }}><Check size={16} /> Confirmar importação</button></div>
    </div>}
    <div className="history-heading"><div><h2>Histórico de importações</h2><p>Arquivos importados neste ambiente</p></div><span className="demo-note">Registros deste navegador</span></div>
    <div className="panel history-panel"><div className="mini-table"><div className="mini-row mini-header"><span>ARQUIVO</span><span>DATA</span><span>REGISTROS</span><span>OCORRÊNCIAS</span></div>{imports.length === 0 ? <div className="empty-state">Nenhuma importação registrada ainda.</div> : imports.map(item => <div className="mini-row" key={item.id}><span className="file-cell"><span className="file-icon"><FileSpreadsheet size={16} /></span><span><b>{item.file}</b><small>{item.id}</small></span></span><span>{item.date}</span><span>{item.rows.toLocaleString('pt-BR')}</span><span><i className="count-dot">{item.findings}</i></span></div>)}</div></div>
    {records.length > 0 && <div className="import-result-note"><CheckCircle2 size={16} />{records.length.toLocaleString('pt-BR')} registro(s) reais importados neste navegador. {findings.length} ocorrência(s) disponíveis para investigação.</div>}
  </>
}

function Occurrences({ findings, query, setQuery, onSelect }: { findings: Finding[]; query: string; setQuery: (value: string) => void; onSelect: (finding: Finding) => void }) {
  const [risk, setRisk] = useState('Todos os riscos')
  const filtered = findings.filter(item => risk === 'Todos os riscos' || item.risk === risk)
  const riskClass = (value: string) => value === 'Alto' ? 'risk-high' : value === 'Médio' ? 'risk-medium' : 'risk-low'
  return <>
    <PageHeading eyebrow="INVESTIGAÇÃO E CONTROLE" title="Central de ocorrências" description="Investigue divergências com evidências rastreáveis. Nenhuma correção é aplicada automaticamente." action={<span className="secure-chip"><ShieldCheck size={15} /> Alterações auditáveis</span>} />
    <div className="occurrence-toolbar"><div className="search-box"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar por SKU, tipo, almoxarifado…" /></div><div className="select-wrap"><Filter size={15} /><select value={risk} onChange={e => setRisk(e.target.value)}><option>Todos os riscos</option><option>Alto</option><option>Médio</option><option>Baixo</option></select><ChevronDown size={14} /></div><span className="result-count">{filtered.length} ocorrência(s)</span></div>
    <div className="panel occurrence-panel"><table className="occurrence-table"><thead><tr><th>OCORRÊNCIA</th><th>MATERIAL / SKU</th><th>ALMOXARIFADO</th><th>RISCO</th><th>STATUS</th><th>ORIGEM</th><th /></tr></thead><tbody>{filtered.map(item => <tr key={item.id} onClick={() => onSelect(item)}><td><span className="occ-id">{item.id}</span><small>{item.type}</small></td><td><b>{item.sku}</b><small>{item.description}</small></td><td>{item.warehouse}</td><td><span className={`risk-tag ${riskClass(item.risk)}`}><span />{item.risk}</span></td><td><StatusTag value={item.status} /></td><td><small>Linha {item.sourceLine}<br />{item.document}</small></td><td><button aria-label={`Investigar ${item.id}`} className="row-open"><ChevronRight size={16} /></button></td></tr>)}</tbody></table>{filtered.length === 0 && <div className="empty-state">Nenhuma ocorrência corresponde aos filtros. Ajuste sua busca ou importe registros.</div>}</div>
    <div className="rule-note occurrence-footnote"><ShieldCheck size={15} /><span>Ocorrências demonstrativas estão identificadas no ambiente. As geradas pela importação usam dados do arquivo e indicam a linha de origem.</span></div>
  </>
}

function StatusTag({ value }: { value: string }) {
  const kind = value === 'Resolvida' ? 'status-resolved' : value === 'Em análise' ? 'status-analysis' : value === 'Aguardando conferência física' ? 'status-waiting' : 'status-new'
  return <span className={`status-tag ${kind}`}><i />{value}</span>
}

function FindingDrawer({ finding, onClose, onUpdate }: { finding: Finding; onClose: () => void; onUpdate: (id: string, values: Partial<Finding>) => void }) {
  const [comment, setComment] = useState('')
  return <div className="drawer-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><aside className="finding-drawer" aria-label="Detalhe da ocorrência">
    <div className="drawer-head"><div><span className="eyebrow">INVESTIGAÇÃO · {finding.id}</span><h2>{finding.type}</h2></div><button className="icon-button" aria-label="Fechar detalhe" onClick={onClose}><X size={19} /></button></div>
    <div className="drawer-content"><div className="drawer-tags"><span className={`risk-tag ${finding.risk === 'Alto' ? 'risk-high' : finding.risk === 'Médio' ? 'risk-medium' : 'risk-low'}`}>{finding.risk} risco</span><StatusTag value={finding.status} /></div>
      <div className="finding-material"><span className="file-icon large"><Boxes size={18} /></span><div><b>{finding.sku}</b><p>{finding.description}</p><small>Almoxarifado {finding.warehouse}</small></div></div>
      <section className="drawer-section"><h3><AlertTriangle size={15} /> Por que foi sinalizada</h3><p>{finding.reason}</p></section>
      <section className="drawer-section"><h3><ClipboardList size={15} /> Evidência do arquivo</h3><div className="evidence-grid"><div><small>QUANTIDADE</small><b className={finding.quantity < 0 ? 'negative' : ''}>{finding.quantity}</b></div><div><small>VALOR UNITÁRIO</small><b>{finding.unitValue == null ? 'Não informado' : money(finding.unitValue)}</b></div><div><small>LINHA DE ORIGEM</small><b>{finding.sourceLine}</b></div><div><small>DOCUMENTO</small><b>{finding.document}</b></div><div><small>DATA</small><b>{finding.date}</b></div></div></section>
      {finding.type === 'Saldo negativo' && <div className="recommendation"><Sparkles size={16} /><div><b>Recomendação de investigação</b><p>Confira as movimentações e documentos de origem próximos desta data no ERP. O relatório recebido não permite determinar a causa do saldo.</p></div></div>}
      <section className="drawer-section"><h3><Activity size={15} /> Histórico e comentários</h3><div className="timeline-entry"><span className="timeline-dot" /><div><b>Ocorrência identificada</b><small>Linha {finding.sourceLine} do arquivo importado · sem integração com ERP</small></div></div>{(finding.history ?? []).map((item, i) => <div className="timeline-entry" key={`history-${i}`}><span className="timeline-dot" /><div><b>Alteração registrada</b><small>{item}</small></div></div>)}{(finding.comments ?? []).map((item, i) => <div className="comment-bubble" key={`comment-${i}`}><b>Alan Maia</b><p>{item}</p></div>)}<form className="comment-form" onSubmit={e => { e.preventDefault(); if (comment.trim()) { const text = comment.trim(); onUpdate(finding.id, { comments: [...(finding.comments ?? []), text], history: [...(finding.history ?? []), `Comentário registrado em ${new Date().toLocaleString('pt-BR')}.`] }); setComment('') } }}><input value={comment} onChange={e => setComment(e.target.value)} placeholder="Adicionar comentário de investigação…" /><button aria-label="Adicionar comentário" disabled={!comment.trim()}><Send size={15} /></button></form></section>
      <section className="drawer-section"><h3><ClipboardList size={15} /> Atualizar status</h3><select className="status-select" value={finding.status} onChange={e => onUpdate(finding.id, { status: e.target.value })}><option>Nova</option><option>Em análise</option><option>Aguardando conferência física</option><option>Correção aprovada</option><option>Resolvida</option><option>Descartada</option></select>{finding.status === 'Descartada' && <p className="discard-note">Registre a justificativa nos comentários para preservar o histórico.</p>}</section>
    </div><div className="drawer-bottom"><ShieldCheck size={14} /> Dados originais preservados · Somente leitura no ERP</div>
  </aside></div>
}

function Assistant({ findings, records, onNavigate }: { findings: Finding[]; records: StockRow[]; onNavigate: (page: Page) => void }) {
  const [answer, setAnswer] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [thread, setThread] = useState<{ question: string; answer: string; evidence: Finding[] }[]>([])
  const prompts = ['Quais materiais apresentam maior quantidade de divergências?', 'Quais registros precisam de conferência primeiro?', 'Quais divergências estão pendentes?', 'Gere um resumo executivo das ocorrências.']
  const ask = (question: string) => {
    const text = normalize(question)
    let selected = findings
    let response = ''
    if (text.includes('maior quantidade') || text.includes('mais diverg')) {
      selected = findings
      const counts = new Map<string, number>()
      findings.forEach(item => counts.set(item.sku, (counts.get(item.sku) ?? 0) + 1))
      const rank = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
      response = rank ? `Nos dados disponíveis, o SKU ${rank[0]} aparece em ${rank[1]} ocorrência(s). Isso é uma contagem de alertas, não uma confirmação de perda ou erro operacional.` : 'Não há ocorrências importadas para responder. Importe um arquivo para iniciar a análise.'
    } else if (text.includes('conferencia') || text.includes('prioridade') || text.includes('primeiro')) {
      selected = findings.filter(f => f.risk === 'Alto' && !['Resolvida', 'Descartada'].includes(f.status))
      response = selected.length ? `Há ${selected.length} ocorrência(s) de alto risco em aberto. Priorize a conferência física e compare os saldos com as movimentações e documentos originais no ERP. Não há evidência suficiente para afirmar a causa.` : 'Não encontrei ocorrência de alto risco em aberto nos dados disponíveis.'
    } else if (text.includes('pendente') || text.includes('almoxarifado')) {
      selected = findings.filter(f => !['Resolvida', 'Descartada'].includes(f.status))
      response = selected.length ? `${selected.length} ocorrência(s) ainda estão em aberto nos dados carregados. Consulte os detalhes abaixo para SKU, almoxarifado e linha de origem.` : 'Não há ocorrência pendente nos dados atualmente carregados.'
    } else if (text.includes('resumo') || text.includes('executivo') || text.includes('semana')) {
      selected = findings
      const high = selected.filter(f => f.risk === 'Alto').length
      response = `Resumo dos dados disponíveis: ${records.length ? `${records.length.toLocaleString('pt-BR')} registros importados por você` : 'nenhum registro real importado'} e ${findings.length} ocorrência(s) no conjunto atual (${high} de alto risco). ${records.length ? 'As ocorrências de importação referenciam linhas do arquivo fornecido.' : 'A lista contém exemplos demonstrativos; importe seus dados para um resumo real.'}`
    } else if (text.includes('saldo negativo') || text.includes('por que') || text.includes('causa')) {
      selected = findings.filter(f => f.type === 'Saldo negativo')
      response = selected.length ? 'Os arquivos mostram saldo negativo, mas não permitem inferir a causa. Compare entradas, saídas, estornos, unidade de medida e documentos no ERP, considerando a data e o SKU indicados. Nenhuma movimentação foi alterada.' : 'Não há saldo negativo identificado nos dados disponíveis. Importe um relatório para executar essa validação.'
    } else if (text.includes('sem moviment')) {
      selected = findings.filter(f => f.type.toLowerCase().includes('movimenta') || f.type.toLowerCase().includes('data'))
      response = selected.length ? `Encontrei ${selected.length} ocorrência(s) com informação de movimentação/data ausente. Ausência de data não prova inatividade; consulte o histórico completo no ERP.` : 'O conjunto carregado não contém histórico suficiente para calcular tempo sem movimentação. Importe um relatório que inclua datas históricas.'
    } else {
      selected = []
      response = 'Consigo responder sobre divergências, saldos negativos, duplicidades e registros importados. Não encontrei evidência suficiente para essa pergunta nos dados disponíveis. Importe um arquivo ou escolha uma pergunta sugerida.'
    }
    setAnswer(response); setThread([...thread, { question, answer: response, evidence: selected.slice(0, 5) }]); setInput('')
  }
  return <>
    <PageHeading eyebrow="INTELIGÊNCIA LOGÍSTICA" title="Assistente IA" description="Pergunte sobre os dados analisados. Respostas limitadas às evidências disponíveis neste navegador." action={<span className="secure-chip"><Sparkles size={15} /> Modo baseado em regras</span>} />
    <div className="assistant-layout"><div className="assistant-main panel"><div className="assistant-intro"><div className="assistant-logo"><Sparkles size={20} /></div><div><h2>Olá, Alan. Vamos analisar seus dados?</h2><p>As respostas são geradas por regras sobre as ocorrências disponíveis. <b>Conexão com um modelo de linguagem ainda não configurada.</b></p></div></div>
      <div className="prompt-grid">{prompts.map(prompt => <button key={prompt} onClick={() => ask(prompt)}>{prompt}<ArrowUpRight size={14} /></button>)}</div>
      {thread.map((turn, index) => <div className="answer-block" key={index}><div className="user-question"><span className="avatar small-avatar">AM</span>{turn.question}</div><div className="assistant-answer"><span className="answer-icon"><Sparkles size={14} /></span><p>{turn.answer}</p>{turn.evidence.length > 0 && <div className="evidence-list"><small>REGISTROS USADOS COMO EVIDÊNCIA</small>{turn.evidence.map(item => <button key={item.id} onClick={() => onNavigate('occurrences')}><b>{item.sku}</b><span>{item.type} · {item.warehouse}</span><ArrowRight size={13} /></button>)}</div>}</div></div>)}
      {answer == null && <div className="assistant-empty"><MessageSquareText size={23} /><b>Faça uma pergunta sobre seu estoque</b><span>Sem dados reais importados, respostas de exemplo são identificadas como demonstrativas.</span></div>}
      <form className="assistant-input" onSubmit={e => { e.preventDefault(); if (input.trim()) ask(input.trim()) }}><input value={input} onChange={e => setInput(e.target.value)} placeholder="Pergunte sobre ocorrências, saldos ou movimentações…" /><button disabled={!input.trim()} aria-label="Enviar pergunta"><Send size={17} /></button></form><div className="assistant-disclaimer"><ShieldCheck size={13} /> Sem evidência suficiente, o assistente informa a limitação. Nenhuma causa é inventada.</div>
    </div><aside className="assistant-side"><div className="panel side-info"><h3><ShieldCheck size={16} /> Sobre as respostas</h3><p>O assistente consulta apenas os dados visíveis nesta sessão de demonstração.</p><div className="info-line"><CheckCircle2 size={14} /> Evidências vinculadas às linhas</div><div className="info-line"><CheckCircle2 size={14} /> Sem alterações no ERP</div><div className="info-line"><CircleHelp size={14} /> LLM não configurado</div></div><div className="panel side-info"><h3><PackageSearch size={16} /> Seus dados</h3><div className="side-metric"><span>Registros importados</span><b>{records.length.toLocaleString('pt-BR')}</b></div><div className="side-metric"><span>Ocorrências disponíveis</span><b>{findings.length}</b></div><button className="side-action" onClick={() => onNavigate('imports')}>Importar arquivo <ArrowRight size={14} /></button></div></aside></div>
  </>
}

function Reports({ findings, imports, records, onExport }: { findings: Finding[]; imports: ImportRecord[]; records: StockRow[]; onExport: () => void }) {
  const [status, setStatus] = useState('Todos os status')
  const filtered = findings.filter(f => status === 'Todos os status' || f.status === status)
  const calculated = filtered.reduce((sum, item) => sum + (item.unitValue != null && item.quantity < 0 ? Math.abs(item.unitValue * item.quantity) : 0), 0)
  const hasDemo = records.length === 0
  return <>
    <PageHeading eyebrow="ANÁLISE GERENCIAL" title="Relatórios" description="Resumo auditável das ocorrências e dos arquivos analisados." action={<button className="button button-primary" onClick={onExport}><Download size={16} /> Exportar CSV</button>} />
    <div className="import-disclaimer"><ShieldCheck size={16} /><span><b>Transparência dos valores.</b> O impacto abaixo considera somente quantidade negativa × valor unitário quando ambos estão presentes; não soma ocorrências sobrepostas. Não representa perda confirmada.</span></div>
    <div className="report-filter panel"><div><b>Filtros do relatório</b><small>Os filtros se aplicam à lista de ocorrências.</small></div><div className="report-controls"><label>STATUS<select value={status} onChange={e => setStatus(e.target.value)}><option>Todos os status</option><option>Nova</option><option>Em análise</option><option>Aguardando conferência</option><option>Resolvida</option><option>Descartada</option></select></label></div></div>
    {hasDemo && <div className="demo-report-banner"><AlertCircle size={17} /> Os dados atuais são de demonstração. Importe seus relatórios para gerar uma análise gerencial real.</div>}
    <section className="report-metrics"><MetricCard icon={<ClipboardList size={18} />} label="Registros analisados" value={records.length ? records.length.toLocaleString('pt-BR') : '2.522'} note={hasDemo ? 'Base demonstrativa' : 'Arquivos importados'} /><MetricCard icon={<AlertTriangle size={18} />} label="Ocorrências filtradas" value={String(filtered.length)} note={`De ${findings.length} identificadas`} tone="amber" /><MetricCard icon={<BarChart3 size={18} />} label="Impacto calculável" value={calculated ? money(calculated) : hasDemo ? 'R$ 1.038' : 'Não calculável'} note={hasDemo ? 'Exemplo; não representa perda' : 'Somente saldo negativo com valor conhecido'} tone="green" /></section>
    <div className="report-grid"><article className="panel report-summary"><div className="panel-heading"><div><h2>Resumo executivo</h2><p>Ocorrências por nível de risco</p></div><span className="report-period">Período: arquivos importados</span></div><div className="risk-breakdown">{(['Alto', 'Médio', 'Baixo'] as const).map(level => { const count = filtered.filter(f => f.risk === level).length; const percent = filtered.length ? Math.round(count / filtered.length * 100) : 0; return <div className="breakdown-row" key={level}><span className={`risk-tag ${level === 'Alto' ? 'risk-high' : level === 'Médio' ? 'risk-medium' : 'risk-low'}`}>{level} risco</span><div className="breakdown-track"><i className={`bar-${level.toLowerCase()}`} style={{ width: `${percent}%` }} /></div><b>{count}</b><small>{percent}%</small></div> })}</div><div className="report-recommend"><Sparkles size={16} /><div><b>Recomendação</b><p>Priorize ocorrências de alto risco; valide os documentos de origem e compare saldos no sistema de gestão antes de aprovar qualquer correção.</p></div></div></article>
      <article className="panel report-history"><div className="panel-heading"><div><h2>Arquivos analisados</h2><p>Histórico recente</p></div><button className="text-link" onClick={onExport}><Download size={14} /> CSV</button></div>{imports.slice(0, 4).map(item => <div className="history-line" key={item.id}><span className="file-icon"><FileSpreadsheet size={15} /></span><div><b>{item.file}</b><small>{item.date} · {item.rows.toLocaleString('pt-BR')} registros</small></div><span className="history-findings">{item.findings} alertas</span></div>)}</article></div>
    <div className="panel report-table"><div className="panel-heading"><div><h2>Detalhamento das ocorrências</h2><p>Selecione um relatório exportável com evidências</p></div><span className="result-count">{filtered.length} itens</span></div><div className="mini-table"><div className="mini-row mini-header"><span>SKU / TIPO</span><span>ALMOXARIFADO</span><span>RISCO</span><span>STATUS</span></div>{filtered.map(item => <div className="mini-row" key={item.id}><span><b>{item.sku}</b><small>{item.type}</small></span><span>{item.warehouse}</span><span><span className={`risk-tag ${item.risk === 'Alto' ? 'risk-high' : item.risk === 'Médio' ? 'risk-medium' : 'risk-low'}`}>{item.risk}</span></span><span><StatusTag value={item.status} /></span></div>)}</div><div className="report-export-bar"><span>O relatório detalhado inclui evidências e linha de origem no CSV exportado.</span><button className="button button-secondary" onClick={onExport}><Download size={15} /> Baixar CSV</button></div></div>
  </>
}
