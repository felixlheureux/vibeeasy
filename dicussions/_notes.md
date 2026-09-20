a container can only access its own repo, never other repos. This is for security reasons.

need improve startup time of containers, via cache and backups.

tests need to ensure cleanup of repos, containers, etc. a conatiner can only be idle for 1min after that it will be terminated. Cleanup should be intelligent and never assume success before proof. maybe we should have a cleanup pipeline? could be used for tests but also for the prod.