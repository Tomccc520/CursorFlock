"""对核心算法的整数与实数模型做反例搜索。需要 z3-solver，运行时不依赖它。"""
from z3 import And, If, Implies, Ints, Not, Reals, Solver, unsat

checks = 0


def prove(name, assumptions, claim):
    """对非空前置条件求反例，超时或无法判定都视为失败。"""
    global checks
    solver = Solver()
    solver.set(timeout=5000)
    solver.add(*assumptions)
    if str(solver.check()) != "sat":
        raise AssertionError(name+" 的前置条件没有可用模型")
    solver.add(Not(claim))
    result = solver.check()
    if result != unsat:
        raise AssertionError((name,result,solver.model() if str(result)=="sat" else solver.reason_unknown()))
    checks += 1


def lookup():
    """假设时间非降，以可见事件数 r 表示分界，证明二分初值、保持、收敛与返回值。"""
    n,r,lo,hi = Ints("n r lo hi")
    domain = [n>=0,n<=10000,r>=0,r<=n]
    prove("初始边界",domain,And(-1<r,r<=n))
    invariant = domain+[-1<=lo,lo<r,r<=hi,hi<=n]
    mid = (lo+hi)/2
    left,right = If(mid<r,mid,lo),If(mid<r,hi,mid)
    prove("二分迭代",invariant+[lo+1<hi],
          And(0<=mid,mid<n,-1<=left,left<r,r<=right,right<=n,right-left<hi-lo))
    prove("返回最后一个可见事件",invariant+[lo+1>=hi],lo==r-1)


def digest():
    """每种精华时长对每个允许的帧数，验证相邻帧与最后停留区间。"""
    i, n = Ints("i n")
    for seconds in (15,30,60):
        duration = seconds*1000
        # 使用整数比例 115/100，避免将浮点舍入误差带入证明。
        for count in range(1,duration//1150+1):
            t = duration*i/count
            end = duration*(i+1)/count
            prove("分段时间",[i>=0,i<count],And(t>=0,t<duration,end-t>=1150,end<=duration,
                  Implies(i==0,t==0),Implies(i==count-1,end==duration)))
    gap = Ints("gap")[0]
    for lower in (0,1650):
        dt = If(gap<lower,lower,If(gap>3500,3500,gap))
        prove("讲解时钟",[gap>=0],And(dt>=lower,dt<=3500,Implies(And(gap>=lower,gap<=3500),dt==gap)))


def visuals():
    """对连续坐标证明滚动覆盖、镜头边界、缓动单调以及选区投影关系。"""
    a,b,x,w,h,top,delta,y,v = Reals("a b x w h top delta y v")
    for f in (lambda t:t*t*(3-2*t),lambda t:t**3*(10+t*(6*t-15))):
        prove("缓动单调",[a>=0,a<=b,b<=1],And(f(a)>=0,f(a)<=f(b),f(b)<=1))
    prove("屏幕投影",[h>0,v>0,v<=1],
          ((y-top)*h/v-(y-(top+delta))*h/v)*v==delta*h)
    for n in range(2,33):
        i = Ints("screen")[0]
        d = (1-v)/(n-1)
        prove("分屏无空隙",[v*(50+41*(n-1))==50,i>=1,i<n],
              And(0<v,v<1,d>0,i*d+v-d==(i-1)*d+v,(n-1)*d+v==1,(v-d)*50==9*v))
    prove("归一化选区缩放",[w>0,0<=x,x<=1],And(0<=x*w,x*w<=w))
    # 分割面积相等，两块按半开区间共享一条边，递归到叶节点不重复覆盖。
    prove("单次切分",[w>0,h>0,x>0,x<w,0<=a,a<w],
          And(x*h+(w-x)*h==w*h,(a<x)!=(x<=a)))


def lifecycle():
    """从有效前缀归纳进度与步骤的范围，终态为吸收态。"""
    p,next_p,step,next_step,total,kind,next_kind = Ints("p next_p step next_step total kind next_kind")
    # -1 为进度未知，0/1/2/3 分别代表开始、进展、完成和出错。
    valid = [p>=-1,p<=100,step>=0,step<total,total<=24,kind>=0,kind<4]
    result = If(next_kind==2,100,If(next_p==-1,p,next_p))
    accepted = And(kind<2,next_kind>=1,next_kind<=3,next_step>=step,next_step<total,result>=p,result<=100)
    prove("状态保持",valid+[accepted],And(result>=-1,result>=p,next_step>=0,next_step<=23,
          Implies(next_kind==2,result==100),Implies(And(next_kind!=2,next_p==-1),result==p)))
    prove("终态关闭",valid+[kind>=2],Not(accepted))


if __name__ == "__main__":
    lookup()
    digest()
    visuals()
    lifecycle()
    print(f"通过 {checks} 个证明条件，反例求解均为 unsat")
