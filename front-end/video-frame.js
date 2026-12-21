export async function playVideoFrame(video){
  if(!video.requestVideoFrameCallback){await video.play();return;}
  const {promise,resolve}=Promise.withResolvers();
  const frame=video.requestVideoFrameCallback(resolve);
  let timeout;
  try{
    await video.play();
    timeout=setTimeout(resolve,130);
    await promise;
  }finally{
    clearTimeout(timeout);
    video.cancelVideoFrameCallback(frame);
  }
}

export function beforeVideoEnd(video,lead){
  if(video.ended||video.duration-video.currentTime<=lead)return Promise.resolve();
  return new Promise(resolve=>{
    let frame;
    function finish(){
      if(frame!==undefined)video.cancelVideoFrameCallback(frame);
      video.removeEventListener('timeupdate',check);
      video.removeEventListener('ended',finish);
      video.removeEventListener('error',finish);
      resolve();
    }
    function check(_,metadata){
      if(video.duration-(metadata?.mediaTime??video.currentTime)<=lead)finish();
      else if(metadata)frame=video.requestVideoFrameCallback(check);
    }
    video.addEventListener('ended',finish);
    video.addEventListener('error',finish);
    if(video.requestVideoFrameCallback)frame=video.requestVideoFrameCallback(check);
    else video.addEventListener('timeupdate',check);
  });
}
