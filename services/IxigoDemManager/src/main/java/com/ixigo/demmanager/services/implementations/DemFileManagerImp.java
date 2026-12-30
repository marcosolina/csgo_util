package com.ixigo.demmanager.services.implementations;

import java.io.File;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import javax.annotation.PostConstruct;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.web.multipart.MultipartFile;

import com.ixigo.demmanager.config.properties.DemFileManagerProps;
import com.ixigo.demmanager.constants.ErrorCodes;
import com.ixigo.demmanager.enums.DemProcessStatus;
import com.ixigo.demmanager.misc.DemFileNames;
import com.ixigo.demmanager.misc.DemFiles;
import com.ixigo.demmanager.misc.Utils;
import com.ixigo.demmanager.models.database.Dem_process_queueDto;
import com.ixigo.demmanager.models.svc.SvcFileInfo;
import com.ixigo.demmanager.repositories.interfaces.RepoProcessQueue;
import com.ixigo.demmanager.services.interfaces.DemFileFormatChecker;
import com.ixigo.demmanager.services.interfaces.DemFileManager;
import com.ixigo.demmanager.services.interfaces.RealMaps;
import com.ixigo.demmanager.services.interfaces.ReplayBuilder;
import com.ixigo.library.enums.DateFormats;
import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.library.utils.DateUtils;

import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;
import reactor.util.function.Tuples;

/**
 * My implementation of the @DemFileManager
 * @author Marco
 *
 */
public class DemFileManagerImp implements DemFileManager {
	private static final Logger _LOGGER = LoggerFactory.getLogger(DemFileManagerImp.class);

	@Autowired
	private DemFileManagerProps props;
	@Autowired
	private IxigoMessageResource msgSource;
	@Autowired
	private RepoProcessQueue repo;
	@Autowired
	private DemFileFormatChecker formatChecker;
	@Autowired
	private RealMaps realMaps;
	@Autowired
	private ReplayBuilder replays;

	/** What a stop in the middle of an upload left. Before the first upload can come, so none of them is being written */
	@PostConstruct
	public void removeUnfinishedUploads() {
		try {
			for (Path part : DemFiles.partsUnder(props.getRootFolder())) {
				Files.deleteIfExists(part);
				_LOGGER.info("Removed an upload that was never finished: {}", part);
			}
		} catch (IOException e) {
			// They cost only their room: no reason not to start
			_LOGGER.warn("Could not look for unfinished uploads: {}", e.toString());
		}
	}

	@Override
	public Mono<Path> store(MultipartFile file) throws IxigoException {
		checkName(DemFileNames.isADemos(file.getOriginalFilename()));
		// @formatter:off
		return writeFileInFolder(file)
				.doOnNext(path -> replays.forget(path.getFileName().toString()))
				.flatMap(path -> { // Save record into Database
					Dem_process_queueDto dto = new Dem_process_queueDto();
					dto.setFile_name(path.toFile().getAbsolutePath());
					dto.setProcess_status(DemProcessStatus.NOT_PROCESSED);
					dto.setQueued_on(DateUtils.getCurrentUtcDateTime());
					
					return repo.insertOrUpdate(dto).map(v -> path);
				})
				// The 3D view of this demo may need a map that nobody has asked for yet
				.doOnNext(realMaps::prepareFor);
		// @formatter:on
	}

	@Override
	public Mono<Resource> load(String filename) throws IxigoException {
		checkName(DemFileNames.isOfANight(filename));
		return Mono.fromSupplier(() -> {
			try {
				String folderName = getFolderFromFileName(filename);
				Path file = props.getRootFolder().resolve(folderName).resolve(filename);
				Resource resource = new UrlResource(file.toUri());

				if (resource.exists() || resource.isReadable()) {
					return resource;
				}
				return null;
			} catch (MalformedURLException e) {
				e.printStackTrace();
				_LOGGER.error(e.getMessage());
				throw new IxigoException(HttpStatus.INTERNAL_SERVER_ERROR, msgSource.getMessage(ErrorCodes.ERROR_READING_DEM_FILE), ErrorCodes.ERROR_READING_DEM_FILE);
			}
		}).subscribeOn(Schedulers.boundedElastic());
	}

	@Override
	public Mono<Map<String, List<SvcFileInfo>>> loadAllFileNames() throws IxigoException {
		return Mono.fromSupplier(() -> {
			Map<String, List<SvcFileInfo>> map = new TreeMap<>(new Comparator<String>() {

				@Override
				public int compare(String o1, String o2) {
					return o1.compareTo(o2) * -1;
				}
				
			});

			List<File> files = new ArrayList<>();
			try {
				DemFiles.under(props.getRootFolder()).stream().map(Path::toFile).forEach(files::add);
			} catch (IOException e) {
				e.printStackTrace();
				throw new IxigoException(HttpStatus.INTERNAL_SERVER_ERROR, e.getMessage(), ErrorCodes.GENERIC);
			}

			Flux.fromStream(files.stream())
				.flatMap(f -> this.formatChecker.isCs2DemFile(f).map(b -> Tuples.of(f, b)))
				.subscribe(tuple -> {
					boolean isCs2DemFile = tuple.getT2();
					File f = tuple.getT1();
					
					String folderName = getFolderFromFileName(f.getName());
					map.compute(folderName, (k, v) -> {
						if (v == null) {
							v = new ArrayList<>();
						}
						SvcFileInfo fi = new SvcFileInfo();
						fi.setName(f.getName());
						fi.setMapName(Utils.getMapNameFromFile(f, isCs2DemFile));

						// Get length of file in bytes
						long fileSizeInBytes = f.length();
						// Convert the bytes to Kilobytes (1 KB = 1024 Bytes)
						long fileSizeInKB = fileSizeInBytes / 1024;
						// Convert the KB to MegaBytes (1 MB = 1024 KBytes)
						long fileSizeInMB = fileSizeInKB / 1024;

						fi.setSize(new BigDecimal(fileSizeInMB).setScale(2, RoundingMode.DOWN).toString() + " MB");
						v.add(fi);

						return v;
					});
				})
			;

			return map;
		}).subscribeOn(Schedulers.boundedElastic());
	}

	/** Before a name from outside becomes a path */
	private void checkName(boolean isGood) throws IxigoException {
		if (!isGood) {
			throw new IxigoException(HttpStatus.BAD_REQUEST, msgSource.getMessage(ErrorCodes.ERROR_INVALID_DEM_FILE_NAME), ErrorCodes.ERROR_INVALID_DEM_FILE_NAME);
		}
	}

	private String getFolderFromFileName(String fileName) {
		String[] arr = fileName.split("-");
		return DateUtils.fromLocalDateToString(DateUtils.fromStringToLocalDate(arr[1], DateFormats.FOLDER_NAME), DateFormats.DB_DATE);
	}

	private Mono<Path> writeFileInFolder(MultipartFile file) {
		// https://stackoverflow.com/questions/62903055/how-to-handle-file-access-in-a-reactive-environment
		return Mono.fromSupplier(() -> {
			try {
				String folderName = getFolderFromFileName(file.getOriginalFilename());
				Path fileFolder = props.getRootFolder().resolve(folderName);
				Files.createDirectories(fileFolder);
				Path fileDestination = fileFolder.resolve(file.getOriginalFilename());

				_LOGGER.debug(String.format("Saving file: %s", fileDestination.toString()));
				// Written beside it and moved into its place once it is all there: who reads the demo that is there now reads
				// it whole, and an upload that breaks off leaves it as it was
				Path part = DemFiles.partOf(fileDestination);
				try {
					Files.copy(file.getInputStream(), part);
					Files.move(part, fileDestination, StandardCopyOption.ATOMIC_MOVE);
				} finally {
					Files.deleteIfExists(part);
				}
				_LOGGER.debug("File saved");

				return fileDestination;
			} catch (Exception e) {
				e.printStackTrace();
				_LOGGER.error(e.getMessage());
				throw new IxigoException(HttpStatus.INTERNAL_SERVER_ERROR, msgSource.getMessage(ErrorCodes.ERROR_WHILE_SAVING_DEM_FILE), ErrorCodes.ERROR_WHILE_SAVING_DEM_FILE);
			}
		}).subscribeOn(Schedulers.boundedElastic());
	}

	@Override
	public Mono<Boolean> removeFromQueue(String filename) throws IxigoException {
		checkName(DemFileNames.isOfANight(filename));
		String folderName = getFolderFromFileName(filename);
		Path file = props.getRootFolder().resolve(folderName).resolve(filename);
		return repo.removeFromQueueById(file.toFile().getAbsolutePath());
	}

}
