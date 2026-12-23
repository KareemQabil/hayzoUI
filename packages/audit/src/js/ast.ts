// Front end 1: the TypeScript compiler API (syntax trees only — no program, no type checker, so it stays fast).
// Used when `typescript` can be resolved from the audited project or from the tool's own optional peer.
import type * as TS from 'typescript'
import type { FileContext } from '../context.ts'
import { normaliseAttrName, type AttrFacts, type ElementFacts } from '../elements.ts'
import { isCssTemplateTag, JsRules, type ArgFact, type RegexUsage } from './rules.ts'

export type TypeScriptModule = typeof TS

const DIRECTION_TEST = /rtl|\bdir\b|direction|isRTL/i
const ASSIGN_OR_ARITH = new Set(['=', '+=', '-=', '+', '-', '*', '/', '<', '>', '<=', '>=', '==', '===', '!=', '!=='])

export function analyzeJsWithAst(
  ts: TypeScriptModule,
  ctx: FileContext,
  source: string,
  fileName: string,
  baseOffset = 0,
): void {
  const SK = ts.SyntaxKind
  const kind = /\.tsx$/i.test(fileName)
    ? ts.ScriptKind.TSX
    : /\.(?:jsx|js|mjs|cjs)$/i.test(fileName)
      ? ts.ScriptKind.JSX
      : /\.(?:mts|cts|ts)$/i.test(fileName)
        ? ts.ScriptKind.TS
        : ts.ScriptKind.TSX
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, kind)
  const rules = new JsRules(ctx)
  const noStringScan = new WeakSet<TS.Node>()
  const at = (pos: number): number => baseOffset + pos
  const textOf = (n: TS.Node): string => source.slice(n.getStart(sf), n.end)
  const arg = (n: TS.Node): ArgFact => ({ text: textOf(n), start: at(n.getStart(sf)) })

  const inDirectionBranch = (node: TS.Node): boolean => {
    let n: TS.Node | undefined = node.parent
    for (let i = 0; n && i < 8; i++, n = n.parent) {
      if (ts.isConditionalExpression(n) && DIRECTION_TEST.test(textOf(n.condition))) return true
      if (ts.isBinaryExpression(n) && (n.operatorToken.kind === SK.AmpersandAmpersandToken || n.operatorToken.kind === SK.BarBarToken) && DIRECTION_TEST.test(textOf(n.left))) return true
      if (ts.isIfStatement(n) && DIRECTION_TEST.test(textOf(n.expression))) return true
    }
    return false
  }

  const styleScope = (node: TS.Node): 'style' | 'sx' | 'object' => {
    let n: TS.Node | undefined = node.parent
    for (let i = 0; n && i < 10; i++, n = n.parent) {
      if (ts.isJsxAttribute(n)) {
        const name = n.name.getText(sf)
        if (name === 'style') return 'style'
        if (name === 'sx') return 'sx'
        return 'object'
      }
      if (ts.isCallExpression(n) && /^(?:styled|makeStyles|createStyles|css|sx)\b/.test(n.expression.getText(sf))) return 'style'
    }
    return 'object'
  }

  const enclosingName = (node: TS.Node): string => {
    let n: TS.Node | undefined = node.parent
    for (let i = 0; n && i < 12; i++, n = n.parent) {
      if (ts.isPropertyAssignment(n)) return n.name.getText(sf)
      if (ts.isVariableDeclaration(n)) return n.name.getText(sf)
      if (ts.isJsxAttribute(n)) return n.name.getText(sf)
    }
    return ''
  }

  const elementFacts = (node: TS.JsxOpeningElement | TS.JsxSelfClosingElement): ElementFacts => {
    const attrs = new Map<string, AttrFacts>()
    let hasSpread = false
    for (const a of node.attributes.properties) {
      if (ts.isJsxSpreadAttribute(a)) {
        hasSpread = true
        continue
      }
      const name = normaliseAttrName(a.name.getText(sf))
      let literal: string | null = null
      let expr: string | null = null
      let valueStart = a.end
      const init = a.initializer
      if (!init) literal = ''
      else if (ts.isStringLiteral(init)) {
        literal = init.text
        valueStart = init.getStart(sf) + 1
      } else if (ts.isJsxExpression(init) && init.expression) {
        const e = init.expression
        if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) {
          literal = e.text
          valueStart = e.getStart(sf) + 1
        } else {
          expr = textOf(e)
          valueStart = e.getStart(sf)
          if (ts.isNumericLiteral(e)) literal = e.text
        }
      }
      attrs.set(name, { name, start: at(a.getStart(sf)), end: at(a.end), literal, expr, valueStart: at(valueStart) })
    }
    const tagStart = node.getStart(sf)
    return { tag: node.tagName.getText(sf), start: at(tagStart), nameEnd: at(node.tagName.end), attrs, hasSpread }
  }

  const regexFact = (node: TS.RegularExpressionLiteral): void => {
    const text = node.text
    const lastSlash = text.lastIndexOf('/')
    const body = text.slice(1, lastSlash)
    const flags = text.slice(lastSlash + 1)
    let usage: RegexUsage = 'other'
    let subject = ''
    const p = node.parent
    if (ts.isCallExpression(p) && p.arguments[0] === node && ts.isPropertyAccessExpression(p.expression)) {
      const method = p.expression.name.text
      if (method === 'replace' || method === 'replaceAll') {
        usage = 'replace'
        subject = textOf(p.expression.expression)
      } else if (method === 'match' || method === 'matchAll' || method === 'search') {
        usage = 'test'
        subject = textOf(p.expression.expression)
      } else if (method === 'regex' || method === 'matches' || method === 'pattern') {
        usage = 'schema'
        subject = enclosingName(p)
      }
    } else if (ts.isPropertyAccessExpression(p) && p.expression === node && ts.isCallExpression(p.parent)) {
      const method = p.name.text
      if (method === 'test' || method === 'exec') {
        usage = 'test'
        const first = p.parent.arguments[0]
        subject = first ? textOf(first) : ''
      }
    } else if (ts.isVariableDeclaration(p) || ts.isPropertyAssignment(p)) {
      usage = 'decl'
      subject = p.name.getText(sf)
      // { pattern: { value: /…/ } } — the field name is one level further out.
      if (subject === 'value' || subject === 'pattern' || subject === 'regex') subject += ' ' + enclosingName(p)
    } else if (ts.isJsxExpression(p)) {
      usage = 'decl'
      subject = enclosingName(p) + ' value'
    }
    rules.onRegex({ body, flags, start: at(node.getStart(sf)), end: at(node.end), usage, subject })
  }

  const visit = (node: TS.Node): void => {
    switch (node.kind) {
      case SK.ImportDeclaration: {
        const imp = node as TS.ImportDeclaration
        if (ts.isStringLiteral(imp.moduleSpecifier)) {
          noStringScan.add(imp.moduleSpecifier)
          const names: { imported: string; local: string }[] = []
          const clause = imp.importClause
          if (clause?.name) names.push({ imported: 'default', local: clause.name.text })
          const bindings = clause?.namedBindings
          if (bindings && ts.isNamedImports(bindings)) {
            for (const el of bindings.elements) names.push({ imported: (el.propertyName ?? el.name).text, local: el.name.text })
          }
          if (names.length) rules.onImport({ module: imp.moduleSpecifier.text, names })
        }
        break
      }
      case SK.ExportDeclaration: {
        const exp = node as TS.ExportDeclaration
        if (exp.moduleSpecifier) noStringScan.add(exp.moduleSpecifier)
        break
      }
      case SK.CallExpression:
      case SK.NewExpression: {
        const call = node as TS.CallExpression | TS.NewExpression
        const callee = call.expression
        let name = ''
        let receiver: string | null = null
        let nameStart = callee.getStart(sf)
        if (ts.isIdentifier(callee)) name = callee.text
        else if (ts.isPropertyAccessExpression(callee)) {
          name = callee.name.text
          receiver = textOf(callee.expression)
          nameStart = callee.name.getStart(sf)
        }
        if (name === 'require' || callee.kind === SK.ImportKeyword) {
          for (const a of call.arguments ?? []) noStringScan.add(a)
        }
        if (name !== '') {
          rules.onCall({
            name,
            receiver,
            isNew: node.kind === SK.NewExpression,
            args: (call.arguments ?? []).map(arg),
            start: at(node.kind === SK.NewExpression ? node.getStart(sf) : nameStart),
            end: at(node.end),
          })
        }
        break
      }
      case SK.PrefixUnaryExpression: {
        const u = node as TS.PrefixUnaryExpression
        if (u.operator === SK.PlusToken) rules.onUnaryPlus(textOf(u.operand), at(u.getStart(sf)), at(u.end))
        break
      }
      case SK.BinaryExpression: {
        const b = node as TS.BinaryExpression
        const op = b.operatorToken.getText(sf)
        if (ASSIGN_OR_ARITH.has(op)) {
          rules.onBinary({ op, left: textOf(b.left), right: textOf(b.right), start: at(b.getStart(sf)), end: at(b.end) })
        }
        break
      }
      case SK.ConditionalExpression: {
        const c = node as TS.ConditionalExpression
        rules.onConditional({
          test: textOf(c.condition),
          whenTrue: textOf(c.whenTrue),
          whenFalse: textOf(c.whenFalse),
          start: at(c.getStart(sf)),
          end: at(c.end),
        })
        break
      }
      case SK.TaggedTemplateExpression: {
        const t = node as TS.TaggedTemplateExpression
        if (isCssTemplateTag(textOf(t.tag))) {
          const tpl = t.template
          const start = tpl.getStart(sf) + 1
          rules.onCssTemplate(source.slice(start, tpl.end - 1), at(start))
          noStringScan.add(tpl)
          if (ts.isTemplateExpression(tpl)) {
            noStringScan.add(tpl.head)
            for (const span of tpl.templateSpans) noStringScan.add(span.literal)
          }
        }
        break
      }
      case SK.TemplateExpression: {
        const t = node as TS.TemplateExpression
        if (!noStringScan.has(t)) {
          const quasis = [t.head.text, ...t.templateSpans.map((s) => s.literal.text)]
          rules.onTemplate({ start: at(t.getStart(sf)), end: at(t.end), quasis, exprs: t.templateSpans.map((s) => arg(s.expression)) })
        }
        break
      }
      case SK.StringLiteral:
      case SK.NoSubstitutionTemplateLiteral: {
        if (noStringScan.has(node)) break
        const start = node.getStart(sf) + 1
        rules.onString(source.slice(start, node.end - 1), at(start), 'string')
        break
      }
      case SK.TemplateHead:
      case SK.TemplateMiddle:
      case SK.TemplateTail: {
        if (noStringScan.has(node)) break
        const start = node.getStart(sf) + 1
        const endTrim = node.kind === SK.TemplateTail ? 1 : 2
        rules.onString(source.slice(start, node.end - endTrim), at(start), 'string')
        break
      }
      case SK.JsxText: {
        const t = node as TS.JsxText
        if (!t.containsOnlyTriviaWhiteSpaces) rules.onString(source.slice(t.pos, t.end), at(t.pos), 'jsx-text')
        break
      }
      case SK.JsxOpeningElement:
      case SK.JsxSelfClosingElement: {
        rules.onElement(elementFacts(node as TS.JsxOpeningElement | TS.JsxSelfClosingElement), inDirectionBranch(node))
        break
      }
      case SK.JsxElement:
      case SK.JsxFragment: {
        const children = (node as TS.JsxElement | TS.JsxFragment).children
        for (let i = 0; i + 1 < children.length; i++) {
          const a = children[i] as TS.JsxChild
          const b = children[i + 1] as TS.JsxChild
          if (ts.isJsxExpression(a) && a.expression && ts.isJsxText(b)) {
            rules.onJsxCountNoun(textOf(a.expression), at(a.expression.getStart(sf)), source.slice(b.pos, b.end))
          }
        }
        break
      }
      case SK.JsxAttribute: {
        // icon={ChevronRight}: a component passed by reference
        const a = node as TS.JsxAttribute
        const init = a.initializer
        if (init && ts.isJsxExpression(init) && init.expression && ts.isIdentifier(init.expression) && /^[A-Z]/.test(init.expression.text)) {
          if (!inDirectionBranch(init)) rules.onIconReference(init.expression.text, at(init.expression.getStart(sf)), at(init.expression.end))
        }
        break
      }
      case SK.PropertyAssignment: {
        const p = node as TS.PropertyAssignment
        if (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) {
          rules.onProp({
            key: p.name.text,
            value: textOf(p.initializer),
            start: at(p.name.getStart(sf)),
            end: at(p.name.end),
            scope: styleScope(p),
          })
        }
        break
      }
      case SK.RegularExpressionLiteral:
        regexFact(node as TS.RegularExpressionLiteral)
        break
      default:
        break
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
}
