// Internal Rust ABI only. Persisted role names and client messages stay unchanged.
export const roleIds=['open','closed','computer','human','observer']
export const pack=values=>values.reduce((word,value,i)=>word|((value&15)<<(4*i)),0)
export const roster=roles=>pack(roles.map(role=>roleIds.indexOf(role)))
