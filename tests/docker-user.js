// Rootless Docker maps namespace root to the daemon's unprivileged user.
// A regular local daemon preserves the caller's numeric IDs on bind mounts.
export function bindUser(options,uid,gid){
  return options.some(option=>option.split(',').includes('name=rootless'))?'0:0':uid+':'+gid
}
