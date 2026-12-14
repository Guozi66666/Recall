import { today, addDays, rate } from './store.js'

const subjects = [
  ['wen','温病学','#ee8850','flame'],
  ['fang','方剂学','#21ac88','flask-conical'],
  ['zhong','中药学','#6eac45','leaf'],
  ['zhen','针灸学','#9a76e6','activity'],
  ['nei','内科学','#ec6984','heart-pulse'],
  ['yao','药理学','#538bef','pill']
]

// These examples contain no user data. All synthetic card IDs start with demo-.
const samples = [
  ['fang','银翘散的组成与功用','解表剂','银翘散 解表','金银花 连翘 辛凉透表 清热解毒',
    '组成：金银花、连翘、苦桔梗、薄荷、竹叶、生甘草、荆芥穗、淡豆豉、牛蒡子。\n功用：辛凉透表，清热解毒。\n主治：温病初起，邪在卫分。'],
  ['wen','卫气营血辨证的四个阶段','辨证理论','温病 辨证','卫分 气分 营分 血分',
    '卫分：发热，微恶风寒，口微渴。\n气分：发热，不恶寒，反恶热，口渴。\n营分：身热夜甚，心烦不寐，舌红绛。\n血分：可见斑疹、出血、舌深绛等表现。'],
  ['zhong','黄芪的性味、归经与功效','补虚药','黄芪 补气','甘 微温 脾 肺 补气升阳',
    '性味：甘，微温。\n归经：脾、肺经。\n功效：补气升阳，固表止汗，利水消肿，生津养血，行滞通痹，托毒排脓，敛疮生肌。'],
  ['zhen','足三里的定位与归经','足阳明胃经','足三里 ST36','犊鼻 3寸 足阳明胃经 合穴',
    '定位：在小腿前外侧，犊鼻下3寸，犊鼻与解溪连线上。\n归经：足阳明胃经，为本经合穴，也是胃的下合穴。'],
  ['nei','左心衰竭的典型表现','循环系统','心力衰竭 心脏','肺淤血 劳力性呼吸困难 端坐呼吸',
    '主要与肺淤血及心排血量降低有关。\n常见劳力性呼吸困难、夜间阵发性呼吸困难、端坐呼吸，也可见乏力及运动耐量下降。'],
  ['yao','阿托品的作用机制','胆碱受体阻断药','阿托品 受体','M胆碱受体 乙酰胆碱',
    '阿托品为竞争性M胆碱受体拮抗药，可阻断乙酰胆碱对M胆碱受体的激动作用。\n可抑制腺体分泌、松弛部分平滑肌，引起扩瞳等效应。'],
  ['fang','四君子汤的组成与功用','补益剂','四君子汤 补气','人参 白术 茯苓 炙甘草 益气健脾',
    '组成：人参、白术、茯苓、炙甘草。\n功用：益气健脾。\n主治：脾胃气虚证。'],
  ['wen','温病三焦辨证的划分','辨证理论','三焦辨证 吴鞠通','肺与心包 脾胃 肝肾',
    '上焦：以肺与心包的病变为主。\n中焦：以脾胃的病变为主。\n下焦：以肝肾的病变为主。'],
  ['zhong','薄荷的性味与功效','解表药','薄荷 辛凉','辛 凉 疏散风热 疏肝行气',
    '性味：辛，凉。归肺、肝经。\n功效：疏散风热，清利头目，利咽透疹，疏肝行气。'],
  ['zhen','合谷穴的定位与归经','手阳明大肠经','合谷 LI4','第二掌骨 手阳明大肠经 原穴',
    '定位：在手背，第二掌骨桡侧的中点处。\n归经：手阳明大肠经，为本经原穴。'],
  ['nei','缺铁性贫血的典型血象','血液系统','贫血 血象','小细胞低色素 降低',
    '典型血象为小细胞低色素性贫血。\n红细胞平均体积、平均血红蛋白量和平均血红蛋白浓度均可降低。'],
  ['yao','青霉素类的抗菌机制','抗菌药物','青霉素 β-内酰胺','青霉素结合蛋白 肽聚糖 细胞壁',
    '与青霉素结合蛋白结合，抑制肽聚糖交联，干扰细菌细胞壁合成。\n对繁殖期敏感细菌的作用较强。']
]

export function seed(){
  const day = today()
  const settings={theme:'system',examName:'期末考试（演示）',examDate:addDays(day,28),intervals:[1,2,4,8,16,31]}
  const logs=[]
  // [days ago, grade]. Sample schedules use the same rules as personal cards.
  const histories=[
    [[5,2],[4,2],[2,0],[1,1]], [[3,2],[2,2]], [],
    [[2,2],[1,0]], [[7,2],[6,2],[4,2]], [],
    [[1,1]], [], [[3,2],[2,2],[0,3]], [[3,2],[2,2],[0,3]],
    [[3,2],[2,2],[0,2]], [[1,2],[0,3]]
  ]
  const cards = samples.map(([subjectId,title,category,tags,keywords,answer],i)=>{
    const history=histories[i]
    const card={id:'demo-'+i,subjectId,title,answer,tags:tags.split(' '),keywords:keywords.split(' '),category,demo:true,
      created:addDays(day,-(history[0]?.[0] || 0)),due:day,grade:null,stage:0}
    for(const [ago,grade] of history) rate({settings,logs},card,grade,addDays(day,-ago))
    return card
  })
  logs.sort((a,b)=>a.day.localeCompare(b.day))
  return {revision:0,subjects:subjects.map(([id,name,color,icon])=>({id,name,color,icon})),cards,logs,settings}
}
