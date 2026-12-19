"""Client CDP minimal (bibliothèque standard uniquement)."""
import base64,json,os,socket,struct,time,urllib.request
class WS:
    def __init__(s,url):
        hp,path=url[5:].split('/',1);h,p=hp.split(':')
        s.k=socket.create_connection((h,int(p)),timeout=90);s.id=0;s.events=[]
        s.k.sendall(f"GET /{path} HTTP/1.1\r\nHost: {hp}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {base64.b64encode(os.urandom(16)).decode()}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode())
        b=b''
        while not b.endswith(b'\r\n\r\n'): b+=s.k.recv(1)
        assert b' 101 ' in b,b
    def rd(s,n):
        b=b''
        while len(b)<n:
            c=s.k.recv(n-len(b))
            if not c: raise EOFError
            b+=c
        return b
    def send(s,t):
        d=t.encode();n=len(d);m=os.urandom(4)
        h=b'\x81'+(bytes([128|n]) if n<126 else b'\xfe'+struct.pack('>H',n) if n<65536 else b'\xff'+struct.pack('>Q',n))
        s.k.sendall(h+m+bytes(c^m[i%4] for i,c in enumerate(d)))
    def recv(s):
        out=b''
        while 1:
            a,b=s.rd(2);n=b&127
            if n==126:n=struct.unpack('>H',s.rd(2))[0]
            elif n==127:n=struct.unpack('>Q',s.rd(8))[0]
            d=s.rd(n)
            if a&15 in(0,1): 
                out+=d
                if a&128:return json.loads(out)
            elif a&15==8: raise EOFError
    def call(s,method,session=None,**params):
        s.id+=1;i=s.id;m={'id':i,'method':method,'params':params}
        if session:m['sessionId']=session
        s.send(json.dumps(m))
        while 1:
            r=s.recv()
            if r.get('id')==i:
                if 'error' in r: raise RuntimeError(r['error'])
                return r['result']
            # La page visée s'est fermée : elle ne répondra plus.
            if r.get('method')=='Target.detachedFromTarget' and session and r['params'].get('sessionId')==session:
                raise RuntimeError('page fermée')
            s.events.append(r)
    def ev(s,session,js):
        r=s.call('Runtime.evaluate',session,expression=js,awaitPromise=True,returnByValue=True,userGesture=True)
        if 'exceptionDetails' in r: raise RuntimeError(r['exceptionDetails'].get('exception',{}).get('description',r))
        return r['result'].get('value')
def connect(port,tries=40):
    for _ in range(tries):
        try: return WS(json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json/version'))['webSocketDebuggerUrl'])
        except OSError: time.sleep(.5)
    raise SystemExit('pas de navigateur')
