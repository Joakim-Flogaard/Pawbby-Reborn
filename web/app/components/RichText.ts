import { h, type VNodeChild } from 'vue'
import { NuxtLink } from '#components'

const TOKENS = /\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`|\[([^\]]+)\]\(([^)]+)\)|\[(\w+)\]|\n/g

/**
 * Shows a translated text that contains **bold**, *italic*, `code`, [links](https://…) or line breaks.
 * [name] shows the slot with that name, for example an icon.
 */
export default defineComponent({
  props: {
    text: { type: String, required: true },
    // CSS classes for the parts of the text
    strong: String,
    code: String,
    link: String
  },
  setup(props, { slots }) {
    return () => {
      const parts: VNodeChild[] = []
      let end = 0
      for (const match of props.text.matchAll(TOKENS)) {
        const [token, strong, em, code, label, href, slot] = match
        parts.push(props.text.slice(end, match.index))
        end = match.index + token.length

        if (strong) parts.push(h('strong', { class: props.strong }, strong))
        else if (em) parts.push(h('em', em))
        else if (code) parts.push(h('code', { class: props.code }, code))
        else if (href) parts.push(h(NuxtLink, { to: href, class: props.link, target: href.startsWith('/') ? undefined : '_blank' }, () => label))
        else if (slot) parts.push(slots[slot]?.())
        else parts.push(h('br'))
      }
      parts.push(props.text.slice(end))
      return parts
    }
  }
})
