from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[1]
from_source=(root/'src/java/com/zcode/jersey/GameEntry.java').read_text()
for needle in ('isCareerTopBar', 'showGlobalPlusDialog', 'showCareerPlusDialog', '全游戏 PLUS'):
    assert needle in from_source, needle
for f in ('screenshots/v021_settings_plus_tab.png','screenshots/v021_career_plus_tab.png'):
    assert (root/f).exists(), f
Im=Image.open(root/'screenshots/v021_career_plus_tab.png').convert('L')
w,h=Im.size
def dark(x0,y0,x1,y1):
    c=Im.crop((int(x0*w),int(y0*h),int(x1*w),int(y1*h))); p=list(c.getdata()); return sum(v<85 for v in p)/len(p)
assert dark(.014,.153,.080,.230) > .18, 'career top-left not detected'
assert dark(.918,.153,.987,.230) > .18, 'career top-right not detected'
print('PASS: global/career tab code + career top-bar detector on real screenshots')
