import type { ExhibitItem } from '../exhibits/types'

export type Memory = Pick<ExhibitItem, 'id' | 'imageUrl' | 'title' | 'date' | 'story'> & { sample?: boolean }

// Display-only postcards use photos already shipped with Sound Path. Never seed them into IndexedDB.
const postcards = [
  ['cat/sleep-1600', '暖冬午睡', '它在围巾上睡着了。原本打算出门的我，决定陪它再晒一会儿太阳。'],
  ['morning', '树梢间的光', '那天起得很早，雾还没有散，光已经悄悄落在了肩上。'],
  ['dusk', '落日的最后一分钟', '回家路上，我们停下自行车，看太阳慢慢滚进山的背面。'],
  ['afternoon', '海盐与风', '大衣的口袋里还装着那天拾到的贝壳。'],
  ['sunset', '玫瑰色的山', '第一次看见雪山变成粉色，大家都忘了说话。'],
  ['midnight', '寄往星空', '抬头找了好久的北斗七星，许的愿望到今天还记得。'],
  ['dawn', '云海之上', '等到第一缕晨光的时候，保温杯里的热茶刚好可以喝了。'],
  ['noon', '沿河散步', '河水绕过石头，和脚步声合成了一首没有歌词的歌。'],
  ['night', '冬夜归途', '车窗上起了一层薄雾，我画了一棵小小的圣诞树。'],
  ['/gallery-assets/samples/kamakura_sea', '在海边过冬', '海风吹乱头发，你的笑声留在了这张照片里。'],
  ['/gallery-assets/samples/afternoon_shadow_study', '午后的信', '拆开贺卡，里面夹着一片从秋天留到现在的叶子。'],
  ['/gallery-assets/samples/misty_dusk_panorama', '山谷回声', '我们对着山谷大声喊了句圣诞快乐。很久以后，回声才回来。'],
]

export const samples: Memory[] = postcards.map(([path, title, story], i) => ({
  id: 'winter-' + i, title, story, date: '12.' + (14 + i), sample: true,
  imageUrl: (path.startsWith('/') ? path : '/photos/' + path) + '.jpg',
}))

// Pre-compressed copies of the same bundled photos, 800px on the long
// edge. Never rewrite a user's IndexedDB or object URL to a static path.
const mobileSamples = samples.map(card => ({
  ...card,
  imageUrl: '/gallery-assets/samples/mobile/' + card.imageUrl.split('/').pop()!.replace(/\.jpg$/, '.webp'),
}))

export const PAGE_SIZE = 24

export function displayMemories(photos: ExhibitItem[], page: number) {
  if (!photos.length) {
    return window.matchMedia('(max-width: 760px), (pointer: coarse)').matches ? mobileSamples : samples
  }
  return photos.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
}
