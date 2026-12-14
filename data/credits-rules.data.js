// 信用积分规则（CW-GZ-007/008）
window.YC_DATA = window.YC_DATA || {};
window.YC_DATA.creditsRules = [
  {
    "behavior": "按时签到、正常签退履约",
    "effect": 1,
    "note": "累计提升星级"
  },
  {
    "behavior": "预约后提前主动取消预约",
    "effect": 0,
    "note": "不扣分"
  },
  {
    "behavior": "预约成功，超时未签到，系统自动释放座位",
    "effect": -1,
    "note": "记违约一次，扣减1星"
  },
  {
    "behavior": "临时离座超时未返回确认，座位被释放",
    "effect": -1,
    "note": "记违约一次，扣减1星"
  },
  {
    "behavior": "被核实为异常物品占座",
    "effect": -2,
    "note": "记严重违约，扣减2星"
  }
];
