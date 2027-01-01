use crate::{gateway, planet_match, rooms};
use base64::{Engine, engine::general_purpose::STANDARD};
use earth_store::Directory;
use sha2::{Digest, Sha256};
use std::{
    env, fs,
    io::{self, BufRead, BufReader},
    path::PathBuf,
    process::{Command, Stdio},
    time::Duration,
};
use tokio::{
    signal::unix::{SignalKind, signal},
    sync::oneshot,
    task,
    time::timeout,
};

pub async fn run() -> io::Result<()> {
    let root = env::var_os("SAVE_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| "local/saves".into());
    fs::create_dir_all(&root)?;
    let directory = Directory::new(root);
    let mut terminate = signal(SignalKind::terminate())?;
    let mut interrupt = signal(SignalKind::interrupt())?;
    let integrity = format!(
        "sha256-{}",
        STANDARD.encode(Sha256::digest(fs::read("web/earth_sim.wasm")?))
    );
    let dir = tempfile::tempdir()?;
    let socket = dir.path().join("worker.sock");
    let path = socket
        .to_str()
        .ok_or(io::ErrorKind::InvalidInput)?
        .to_owned();
    let mut worker = Command::new("node");
    #[cfg(target_os = "linux")]
    {
        use std::os::unix::process::CommandExt;

        let parent = std::process::id() as libc::pid_t;
        // The worker cannot save or serve without the gateway. Arm the death
        // signal before exec, then check for a parent lost between fork and prctl.
        // SAFETY: the post-fork hook uses only libc calls and constructs no
        // allocated error messages. The spawning thread runs the host to exit.
        unsafe {
            worker.pre_exec(move || {
                if libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGKILL, 0, 0, 0) != 0 {
                    return Err(io::Error::last_os_error());
                }
                if libc::getppid() != parent {
                    return Err(io::Error::from_raw_os_error(libc::ESRCH));
                }
                Ok(())
            });
        }
    }
    let mut child = worker
        .arg("src/server.js")
        .env("EARTH_WORKER", &socket)
        .env_remove("SAVE_DIR")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()?;
    let input = child.stdout.take().unwrap();
    let output = child.stdin.take().unwrap();
    let (ready, started) = oneshot::channel();
    // Drain requests on a dedicated thread, including the final saves while
    // the public endpoint shuts down. Filesystem syncs never block Tokio.
    let mut storage = task::spawn_blocking(move || {
        let mut reader = BufReader::new(input);
        let mut line = String::new();
        reader.read_line(&mut line)?;
        if line != "ready\n" {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let _ = ready.send(());
        rooms::serve(directory, reader, output)
    });
    let public = async {
        timeout(Duration::from_secs(20), started)
            .await
            .map_err(|_| io::ErrorKind::TimedOut)?
            .map_err(io::Error::other)?;
        gateway::run(path, integrity).await
    };
    let result = tokio::select! {
        result=public=>result,
        _=terminate.recv()=>Ok(()),
        _=interrupt.recv()=>Ok(()),
        _=&mut storage=>{
            let _=child.kill();
            child.wait()?;
            return Err(io::Error::other("simulation channel closed unexpectedly"))
        }
    };
    planet_match::shutdown().await;
    // SAFETY: this is our unreaped child. Its PID cannot be reused until wait.
    unsafe {
        libc::kill(child.id() as libc::pid_t, libc::SIGTERM);
    }
    let deadline = tokio::time::Instant::now() + Duration::from_secs(8);
    let status = loop {
        if let Some(status) = child.try_wait()? {
            break status;
        }
        if tokio::time::Instant::now() >= deadline {
            let _ = child.kill();
            child.wait()?;
            return Err(io::ErrorKind::TimedOut.into());
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    };
    storage.await??;
    result?;
    if !status.success() {
        return Err(io::Error::other("simulation shutdown failed"));
    }
    Ok(())
}
